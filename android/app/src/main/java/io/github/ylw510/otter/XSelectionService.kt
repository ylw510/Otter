package io.github.ylw510.otter

import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.PixelFormat
import android.graphics.Rect
import android.os.Build
import android.os.PowerManager
import android.view.Gravity
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import kotlinx.coroutines.*

class XSelectionService : AccessibilityService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val windows by lazy { getSystemService(WindowManager::class.java) }
    private val model by lazy { ModelClient(applicationContext) }
    private val settings by lazy { SettingsStore(applicationContext) }
    private var current: Session? = null
    private val optionListener = SharedPreferences.OnSharedPreferenceChangeListener { _, _ -> dismiss() }

    override fun onServiceConnected() {
        super.onServiceConnected()
        xOptions().registerOnSharedPreferenceChangeListener(optionListener)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent) {
        if (event.packageName?.toString() != X_PACKAGE) return
        val longPress = event.eventType == AccessibilityEvent.TYPE_VIEW_LONG_CLICKED
        if (!longPress && event.eventType != AccessibilityEvent.TYPE_VIEW_TEXT_SELECTION_CHANGED) return
        if (event.isPassword || (!longPress && event.fromIndex >= 0 && event.fromIndex == event.toIndex)) {
            dismiss()
            return
        }
        val node = event.source ?: return dismiss()
        if (!node.safeSource()) {
            node.release()
            dismiss()
            return
        }
        val from = if (longPress) -1 else event.fromIndex
        val to = if (longPress) -1 else event.toIndex
        val previous = current
        if (previous != null && previous.node == node && previous.selection != null &&
            (longPress || previous.selection == node.selection(from, to))) {
            node.release()
            return
        }
        dismiss()
        val session = Session(node)
        current = session
        session.begin(from, to, longPress, node.text?.toString())
    }

    private fun foreground(windowId: Int): Boolean {
        if (!getSystemService(PowerManager::class.java).isInteractive ||
            getSystemService(KeyguardManager::class.java).isKeyguardLocked) return false
        val root = rootInActiveWindow ?: return false
        return try {
            root.packageName?.toString() == X_PACKAGE && root.windowId == windowId
        } finally {
            root.release()
        }
    }

    private inner class Session(val node: AccessibilityNodeInfo) {
        private val tasks = CoroutineScope(scope.coroutineContext + SupervisorJob(scope.coroutineContext.job))
        private var card: SelectionCard? = null
        private var request: Job? = null
        var selection: XSelection? = null
            private set

        fun begin(from: Int, to: Int, longPress: Boolean, originalText: String?) {
            tasks.launch {
                // Wait for the selection handles to settle before starting a billable request.
                delay(if (longPress) 550 else 380)
                if (!foreground(node.windowId) || !node.refresh()) return@launch dismiss()
                // Never apply event offsets to text which changed during debounce.
                var range = if (node.text?.toString() == originalText) node.selection(from, to) else node.selection()
                if (longPress && range == null) {
                    delay(350)
                    if (foreground(node.windowId) && node.refresh()) range = node.selection()
                }
                val selected = range ?: return@launch dismiss()
                selection = selected
                if (!show(selected)) return@launch dismiss()
                // Limit foreground checks to the lifetime of the visible card.
                repeat(120) {
                    delay(750)
                    if (!foreground(node.windowId)) return@launch dismiss()
                }
                dismiss()
            }
        }

        private fun show(selected: XSelection): Boolean {
            val bounds = Rect().also { node.getBoundsInScreen(it) }
            val metrics = resources.displayMetrics
            val atTop = selected.editable || bounds.centerY() > metrics.heightPixels / 2
            val params = WindowManager.LayoutParams(
                minOf(metrics.widthPixels - (24 * metrics.density).toInt(), (420 * metrics.density).toInt()),
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_SECURE,
                PixelFormat.TRANSLUCENT
            ).apply {
                gravity = Gravity.CENTER_HORIZONTAL or if (atTop) Gravity.TOP else Gravity.BOTTOM
                y = (16 * metrics.density).toInt()
            }
            val query = selected.query
            val panel = SelectionCard(this@XSelectionService, query, move = {
                val wasTop = params.gravity and Gravity.VERTICAL_GRAVITY_MASK == Gravity.TOP
                val position = if (wasTop) Gravity.BOTTOM else Gravity.TOP
                params.gravity = Gravity.CENTER_HORIZONTAL or position
                card?.let { windows.updateViewLayout(it.view, params) }
            }, close = ::dismiss, generate = { generate(selected, query) })
            try {
                windows.addView(panel.view, params)
            } catch (_: WindowManager.BadTokenException) {
                return false
            } catch (_: SecurityException) {
                return false
            }
            card = panel
            if (query.lookup && xOptions().getBoolean(AUTO_LOOKUP, false)) {
                generate(selected, query)
            } else {
                panel.prompt(if (query.lookup) "点翻译会把选词和原句发送给模型。"
                    else "只发送选中文字。选择一种写法后可替换原文。")
            }
            return true
        }

        private fun generate(selected: XSelection, query: Query) {
            val panel = card ?: return
            if (request?.isActive == true) return
            panel.prompt(if (query.lookup) "正在解释…" else "正在生成四种写法…", loading = true)
            request = tasks.launch {
                try {
                    val config = withContext(Dispatchers.IO) { settings.load() }
                    if (config.key.isBlank()) {
                        panel.prompt("请先在 Otter 设置中保存模型和 API Key。")
                        return@launch
                    }
                    if (!foreground(node.windowId)) return@launch dismiss()
                    val answers = withContext(Dispatchers.IO) { model.request(config, query) }
                    if (!foreground(node.windowId)) return@launch dismiss()
                    panel.results(answers,
                        copy = { answer ->
                            getSystemService(ClipboardManager::class.java)
                                .setPrimaryClip(ClipData.newPlainText("Otter", answer))
                            panel.message("已复制")
                        },
                        replace = { answer ->
                            if (foreground(node.windowId) && node.applyChoice(selected, answer)) dismiss()
                            else panel.message("选区已变或 X 不支持替换，请复制后手动粘贴。")
                        },
                        save = {
                            tasks.launch {
                                val saved = withContext(Dispatchers.IO) {
                                    runCatching {
                                        Vocabulary(applicationContext).use {
                                            it.save(Word(query.text, query.sentence, answers.first()))
                                        }
                                    }.isSuccess
                                }
                                panel.message(if (saved) "已收藏" else "无法保存，请重试")
                            }
                        })
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    ensureActive()
                    panel.prompt(if (e is ModelError) e.message.orEmpty() else "请求失败，请检查模型配置。")
                }
            }
        }

        fun close() {
            tasks.cancel()
            card?.let { windows.removeViewImmediate(it.view) }
            card = null
            node.release()
        }
    }

    private fun dismiss() {
        val previous = current
        current = null
        previous?.close()
    }

    override fun onInterrupt() = dismiss()

    override fun onUnbind(intent: Intent?): Boolean {
        dismiss()
        xOptions().unregisterOnSharedPreferenceChangeListener(optionListener)
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        dismiss()
        scope.cancel()
        xOptions().unregisterOnSharedPreferenceChangeListener(optionListener)
        super.onDestroy()
    }
}

@Suppress("DEPRECATION")
private fun AccessibilityNodeInfo.release() {
    if (Build.VERSION.SDK_INT < 33) recycle()
}
