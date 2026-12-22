package io.github.ylw510.otter

import android.app.PendingIntent
import android.app.StatusBarManager
import android.content.ClipboardManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import android.os.Build
import android.service.quicksettings.TileService
import android.widget.Toast

class LookupTile : TileService() {
    override fun onClick() {
        super.onClick()
        if (isLocked) unlockAndRun { openLookup() } else openLookup()
    }

    // The PendingIntent overload was added in API 34. The Intent overload runs only on older OS versions.
    @android.annotation.SuppressLint("StartActivityAndCollapseDeprecated")
    @Suppress("DEPRECATION")
    private fun openLookup() {
        val target = Intent(this, ClipboardActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_MULTIPLE_TASK)
        if (Build.VERSION.SDK_INT >= 34) {
            startActivityAndCollapse(PendingIntent.getActivity(this, 0, target, PendingIntent.FLAG_IMMUTABLE))
        } else {
            startActivityAndCollapse(target)
        }
    }
}

class ClipboardActivity : SelectionActivity() {
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        // Only a foreground window opened by the tile may request this one-time paste.
        if (hasFocus && !assistant.initialized) {
            val text = clipboardText()
            assistant.initialize(text, true)
            if (text.isBlank()) Toast.makeText(this, "未读取到文字，请手动粘贴", Toast.LENGTH_SHORT).show()
        }
    }
}

fun Context.clipboardText(): String = try {
    val clip = getSystemService(ClipboardManager::class.java).primaryClip
    if (clip != null && clip.itemCount > 0) clip.getItemAt(0).text?.toString().orEmpty() else ""
} catch (_: SecurityException) {
    ""
}

fun Context.addLookupTile() {
    val help = "下拉快捷设置，点编辑，添加「Otter 剪贴板查词」"
    fun show(message: String) = Toast.makeText(this, message, Toast.LENGTH_LONG).show()
    if (Build.VERSION.SDK_INT >= 33) {
        val manager = getSystemService(StatusBarManager::class.java)
        if (manager != null) {
            try {
                manager.requestAddTileService(
                    ComponentName(this, LookupTile::class.java), "Otter 剪贴板查词",
                    Icon.createWithResource(this, R.drawable.clipboard_lookup), mainExecutor
                ) { result ->
                    when (result) {
                        StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED,
                        StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED ->
                            show("复制原句后，下拉快捷设置点「Otter 剪贴板查词」")
                        else -> show(help)
                    }
                }
                return
            } catch (_: SecurityException) {
                // Some devices allow only manual placement.
            }
        }
    }
    show(help)
}
