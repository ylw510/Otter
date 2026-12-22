package io.github.ylw510.otter

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

class MainActivity : OtterActivity()

class ProcessTextActivity : OtterActivity()

abstract class OtterActivity : ComponentActivity() {
    protected val assistant by viewModels<Assistant>()
    private val sheet get() = this !is MainActivity
    private val readOnly get() = this !is ProcessTextActivity || intent.action != Intent.ACTION_PROCESS_TEXT ||
        intent.getBooleanExtra(Intent.EXTRA_PROCESS_TEXT_READONLY, true)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (this is ProcessTextActivity) {
            val translate = Build.VERSION.SDK_INT >= 29 && intent.action == Intent.ACTION_TRANSLATE
            val extra = when {
                intent.action == Intent.ACTION_PROCESS_TEXT -> Intent.EXTRA_PROCESS_TEXT
                intent.action == Intent.ACTION_SEND || translate -> Intent.EXTRA_TEXT
                else -> null
            }
            val validType = intent.type == "text/plain" || (translate && intent.type == null)
            if (extra == null || !validType) {
                finish()
                return
            }
            val selection = intent.getCharSequenceExtra(extra)?.toString().orEmpty()
            assistant.initialize(selection, readOnly || englishToken.matches(selection.trim()))
        } else if (this is MainActivity) {
            assistant.initialize("", false)
        }
        setContent {
            val secure = assistant.page == Page.Settings
            DisposableEffect(secure) {
                val flag = WindowManager.LayoutParams.FLAG_SECURE
                if (secure) window.addFlags(flag)
                onDispose { if (secure) window.clearFlags(flag) }
            }
            MaterialTheme(colorScheme = palette) {
                OtterApp(assistant, sheet, ::finish, ::copyText, if (readOnly) null else ::replace)
            }
        }
    }

    internal fun replace(text: String) {
        if (readOnly) return
        setResult(Activity.RESULT_OK, Intent().putExtra(Intent.EXTRA_PROCESS_TEXT, text))
        finish()
    }

    internal fun copyText(text: String) {
        getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Otter", text))
        if (Build.VERSION.SDK_INT < 33) Toast.makeText(this, "已复制", Toast.LENGTH_SHORT).show()
        if (sheet) finish()
    }
}

val palette = lightColorScheme(
    primary = Color(0xFF5341C9), onPrimary = Color.White,
    primaryContainer = Color(0xFFECE9FF), onPrimaryContainer = Color(0xFF4231AB),
    background = Color(0xFFF7F7FC), surface = Color.White,
    onSurface = Color(0xFF202037), onSurfaceVariant = Color(0xFF65657C),
    outline = Color(0xFF82819A), outlineVariant = Color(0xFFE3E2EE)
)
val tile = RoundedCornerShape(18.dp)

@Composable
private fun OtterApp(
    vm: Assistant, sheet: Boolean, close: () -> Unit, copy: (String) -> Unit, replace: ((String) -> Unit)?
) {
    BackHandler(vm.page != Page.Write) { vm.open(Page.Write) }
    val background = if (sheet) Color.Transparent else palette.background
    Box(Modifier.fillMaxSize().background(background), contentAlignment = Alignment.BottomCenter) {
        if (sheet) Box(Modifier.matchParentSize().clickable(
            interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = close
        ))
        Column(
            Modifier.statusBarsPadding().imePadding().widthIn(max = 640.dp).fillMaxWidth()
                .fillMaxHeight(if (sheet) 0.82f else 1f)
                .background(palette.background, RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp))
                .navigationBarsPadding().padding(horizontal = 18.dp)
        ) {
            if (sheet) Box(Modifier.padding(top = 10.dp).size(36.dp, 4.dp)
                .background(Color(0xFFD3D2E1), tile).align(Alignment.CenterHorizontally))
            Row(Modifier.fillMaxWidth().height(68.dp), verticalAlignment = Alignment.CenterVertically) {
                Image(painterResource(R.drawable.otter), null, Modifier.size(37.dp))
                Spacer(Modifier.width(10.dp))
                Text("Otter", fontSize = 24.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.7).sp)
                Spacer(Modifier.weight(1f))
                if (vm.page == Page.Write) {
                    val context = androidx.compose.ui.platform.LocalContext.current
                    IconButton({ context.startActivity(Intent(context, LearningActivity::class.java)) }) { Icon(Icons.Default.Star, "生词本", tint = palette.primary) }
                    IconButton({ vm.open(Page.Settings) }) { Icon(Icons.Default.Settings, "设置") }
                } else {
                    TextButton({ vm.open(Page.Write) }) { Text("返回助手") }
                }
                if (sheet) IconButton(close) { Icon(Icons.Default.Close, "关闭") }
            }
            when (vm.page) {
                Page.Write -> Writer(vm, copy, replace)
                Page.Settings -> Settings(vm)
                Page.Overlay -> XOverlaySettings(vm)
            }
        }
    }
}
