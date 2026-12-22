package io.github.ylw510.otter

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.net.toUri
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream

internal const val LEARNING_ORIGIN = "https://appassets.androidplatform.net"
internal const val LEARNING_PAGE = "$LEARNING_ORIGIN/mobile/panel.html"

internal class LearningAssets(private val assets: android.content.res.AssetManager) : WebViewClient() {
    private val paths = Regex("(mobile/panel[.]html|(?:assets|reading|phonetics)/[A-Za-z0-9_-]+[.][A-Za-z0-9]+)")

    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
        request.url.toString().substringBefore('#') != LEARNING_PAGE

    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse =
        response(request.url.toString().substringBefore('#'))

    fun response(url: String): WebResourceResponse {
        val path = url.removePrefix("$LEARNING_ORIGIN/")
        if (url != path && paths.matches(path)) {
            val type = when (path.substringAfterLast('.')) {
                "html" -> "text/html"
                "js" -> "application/javascript"
                "wasm" -> "application/wasm"
                "css" -> "text/css"
                "txt" -> "text/plain"
                "png" -> "image/png"
                else -> "application/octet-stream"
            }
            val stream = runCatching { assets.open(path) }.getOrNull()
            if (stream != null) return WebResourceResponse(type, null, stream)
        }
        return WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", emptyMap(), ByteArrayInputStream(byteArrayOf()))
    }
}

// Only the private article entry point accepts text. Launcher intents always open the word list.
class MainActivity : LearningActivity()

class ArticleActivity : LearningActivity() {
    override fun initialArticle() = intent.getStringExtra(Intent.EXTRA_TEXT).orEmpty().take(100000)
}

abstract class LearningActivity : ComponentActivity() {
    protected open fun initialArticle() = ""
    private lateinit var web: WebView
    private var article = ""
    private val store by lazy { LearningStore(applicationContext) }
    private val speech by lazy { LearningSpeech(applicationContext) { id, error -> reply(id, error) } }
    private data class Transfer(val id: Int, val data: ByteArray?)
    private var transfer: Transfer? = null
    private val open = registerForActivityResult(ActivityResultContracts.OpenDocument(), ::document)
    private val save = registerForActivityResult(ActivityResultContracts.CreateDocument("application/octet-stream"), ::document)

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        article = initialArticle()
        web = WebView(this).apply {
            settings.apply {
                allowFileAccess = false
                allowContentAccess = false
                blockNetworkLoads = true
                domStorageEnabled = true
                javaScriptEnabled = true
            }
            webViewClient = LearningAssets(assets)
            webChromeClient = WebChromeClient()
            addJavascriptInterface(Bridge(), "OtterHost")
        }
        val frame = FrameLayout(this)
        frame.addView(web)
        ViewCompat.setOnApplyWindowInsetsListener(frame) { view, insets ->
            val safe = insets.getInsets(WindowInsetsCompat.Type.systemBars() or
                WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
            insets
        }
        setContentView(frame)
        onBackPressedDispatcher.addCallback(this) {
            if (web.canGoBack()) web.goBack() else finish()
        }
        web.loadUrl(if (article.isEmpty()) LEARNING_PAGE else "$LEARNING_PAGE#library")
    }

    override fun onDestroy() {
        web.removeJavascriptInterface("OtterHost")
        speech.close()
        (web.parent as? FrameLayout)?.removeView(web)
        web.destroy()
        super.onDestroy()
    }

    private inner class Bridge {
        @JavascriptInterface fun usage() = ModelUsage(applicationContext).rows()
        @JavascriptInterface fun takeArticle(): String = article.also { article = "" }
        @JavascriptInterface fun load() = store.load()
        @JavascriptInterface fun commit(data: String) = store.commit(data)
        @JavascriptInterface fun preferences() = store.preferences().toString()
        @JavascriptInterface fun configure(json: String) = store.configure(JSONObject(json))
        @JavascriptInterface fun stopSpeech() = runOnUiThread { speech.stop() }

        @JavascriptInterface fun inbox(): String = Vocabulary(applicationContext).use { db ->
            val rows = JSONArray()
            for ((id, word) in db.pending()) {
                rows.put(JSONObject().put("token", id).put("word", word.text)
                    .put("sentence", word.sentence.ifBlank { null }).put("explanation", word.explanation)
                    .put("source_url", "").put("source_site", "Android").put("preserveExisting", true))
            }
            rows.toString()
        }

        @JavascriptInterface fun acknowledge(json: String): Boolean = runCatching {
            val ids = JSONArray(json)
            Vocabulary(applicationContext).use { db -> db.acknowledge(List(ids.length()) { ids.getLong(it) }) }
        }.isSuccess

        @JavascriptInterface fun invoke(id: Int, method: String, json: String) {
            dispatch(id) {
                val args = withContext(Dispatchers.Default) { JSONObject(json) }
                when (method) {
                    "modelSettings" -> {
                        startActivity(Intent(this@LearningActivity, ModelSettingsActivity::class.java))
                        reply(id)
                    }
                    "overlaySettings" -> {
                        startActivity(Intent(this@LearningActivity, OverlaySettingsActivity::class.java))
                        reply(id)
                    }
                    "addLookupTile" -> {
                        addLookupTile()
                        reply(id)
                    }
                    "backup" -> reply(id, result = withContext(Dispatchers.IO) { BackupTransport().request(args) })
                    "complete" -> reply(id, result = withContext(Dispatchers.IO) {
                        val profile = args.getString("profile")
                        val config = SettingsStore(applicationContext).load()
                        if (profile.isEmpty() || profile != store.profile || config.key.isEmpty()) {
                            throw ModelError("请在右上角设置中检查模型与 API Key")
                        }
                        ModelClient(applicationContext).complete(config, args.getString("system"), args.getJSONObject("input"))
                    })
                    "speak" -> speech.speak(id, args.getString("text"), args.getString("lang"), args.getDouble("rate").toFloat())
                    "daily" -> reply(id, result = withContext(Dispatchers.IO) {
                        runCatching { store.snapshot() }.getOrElse { throw ModelError("尚无可用的本机快照") }
                    })
                    "browse" -> {
                        val uri = args.getString("url").toUri()
                        require(uri.scheme in setOf("http", "https") && !uri.host.isNullOrBlank() && uri.userInfo == null)
                        startActivity(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE))
                        reply(id)
                    }
                    "openFile", "saveFile" -> {
                        val data = if (method == "openFile") null else withContext(Dispatchers.Default) {
                            Base64.decode(args.getString("data"), Base64.NO_WRAP)
                        }
                        if (transfer != null) throw ModelError("请先完成上一次文件操作")
                        if (data == null) open.launch(arrayOf("*/*"))
                        else save.launch(args.getString("name").substringAfterLast('/').take(120))
                        transfer = Transfer(id, data)
                    }
                    else -> throw ModelError("未知操作")
                }
            }
        }
    }

    private fun dispatch(id: Int, block: suspend () -> Unit) {
        lifecycleScope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: ModelError) {
                reply(id, e.message)
            } catch (_: Exception) {
                reply(id, "操作失败，请检查设置、文件或可用空间")
            }
        }
    }

    private fun reply(id: Int, error: String? = null, result: Any? = null) {
        if (isDestroyed || isFinishing) return
        val args = JSONArray().put(id).put(error).put(result)
        web.evaluateJavascript("window.otterReply(...$args)", null)
    }

    private fun document(uri: Uri?) {
        val task = transfer ?: return
        transfer = null
        if (uri == null) return reply(task.id, "已取消")
        dispatch(task.id) {
            val result = withContext(Dispatchers.IO) {
                require(uri.scheme == "content")
                if (task.data != null) {
                    checkNotNull(contentResolver.openOutputStream(uri, "wt")).use { it.write(task.data) }
                    null
                } else {
                    checkNotNull(contentResolver.openInputStream(uri)).use { input ->
                        Base64.encodeToString(input.readBackup(), Base64.NO_WRAP)
                    }
                }
            }
            reply(task.id, result = result)
        }
    }
}
