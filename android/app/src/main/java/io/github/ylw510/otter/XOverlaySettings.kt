package io.github.ylw510.otter

import android.accessibilityservice.AccessibilityServiceInfo
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.view.accessibility.AccessibilityManager
import android.widget.Toast
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner

internal const val AUTO_LOOKUP = "autoLookup"
internal fun Context.xOptions() = getSharedPreferences("x_selection", Context.MODE_PRIVATE)

private fun Context.serviceEnabled(): Boolean {
    val service = ComponentName(this, XSelectionService::class.java)
    return getSystemService(AccessibilityManager::class.java)
        .getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
        .any { ComponentName.unflattenFromString(it.id) == service }
}

@Composable
internal fun XOverlaySettings(vm: Assistant) {
    val context = LocalContext.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val prefs = remember { context.xOptions() }
    var enabled by remember { mutableStateOf(context.serviceEnabled()) }
    var auto by remember { mutableStateOf(prefs.getBoolean(AUTO_LOOKUP, false)) }
    DisposableEffect(lifecycle) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                enabled = context.serviceEnabled()
                auto = prefs.getBoolean(AUTO_LOOKUP, false)
            }
        }
        lifecycle.addObserver(observer)
        onDispose { lifecycle.removeObserver(observer) }
    }
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text("X 划词悬浮窗", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        Hint("仅用于 X 安卓客户端。在正文里选中单词可查看原句和中文释义，在输入框里选中草稿可生成四种英文写法。")
        Surface(shape = tile, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("1   模型连接", fontWeight = FontWeight.Bold)
                if (vm.config.key.isBlank()) {
                    Hint("请先保存 API Key。未配置时悬浮窗只能预览选区。")
                    TextButton({ context.startActivity(Intent(context, ModelSettingsActivity::class.java)) }) { Text("配置模型") }
                } else {
                    Text("${vm.config.provider.label}  ·  ${vm.config.model}", color = palette.primary)
                }
            }
        }
        Surface(shape = tile) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("2   选中即翻译", Modifier.weight(1f), fontWeight = FontWeight.Bold)
                    Switch(checked = auto, onCheckedChange = {
                        prefs.edit().putBoolean(AUTO_LOOKUP, it).apply()
                        auto = it
                    })
                }
                Hint("开启后，X 只读区域的选词和所在句会自动发送给所选模型服务商，可能包含私信并产生费用。关闭后需点「翻译」才发送。")
                Hint("输入框只在点「改写」时发送选中的文字。点「替换」才会修改草稿，Otter 不会代你发送消息。")
            }
        }
        Surface(shape = tile, color = palette.primaryContainer) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("3   无障碍服务 · " + if (enabled) "已开启" else "未开启", fontWeight = FontWeight.Bold)
                Text("在系统无障碍设置的已下载应用中找到「Otter · X 划词助手」，开启或关闭服务。无需单独授予悬浮窗权限。")
                Button(onClick = {
                    runCatching { context.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
                        .onFailure { Toast.makeText(context, "请手动打开系统无障碍设置", Toast.LENGTH_LONG).show() }
                }, modifier = Modifier.fillMaxWidth()) { Text("打开系统无障碍设置") }
            }
        }
        Hint("服务仅处理 X 公开的选区，跳过密码框。部分版本不提供选区信息，可复制原句后用下拉快捷查词。")
    }
}
