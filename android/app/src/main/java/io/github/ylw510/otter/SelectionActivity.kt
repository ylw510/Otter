package io.github.ylw510.otter

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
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

class ProcessTextActivity : SelectionActivity()

abstract class SelectionActivity : ComponentActivity() {
    protected val assistant by viewModels<Assistant>()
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
        }
        setContent {
            MaterialTheme(colorScheme = palette) {
                SelectionDialog(assistant, ::finish, ::copyText, if (readOnly) null else ::replace)
            }
        }
    }

    override fun onResume() {
        super.onResume()
        assistant.refreshConfig()
    }

    internal fun replace(text: String) {
        if (readOnly) return
        setResult(Activity.RESULT_OK, Intent().putExtra(Intent.EXTRA_PROCESS_TEXT, text))
        finish()
    }

    internal fun copyText(text: String) {
        getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Otter", text))
        if (Build.VERSION.SDK_INT < 33) Toast.makeText(this, "已复制", Toast.LENGTH_SHORT).show()
        finish()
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
private fun SelectionDialog(
    vm: Assistant, close: () -> Unit, copy: (String) -> Unit, replace: ((String) -> Unit)?
) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.BottomCenter) {
        Box(Modifier.matchParentSize().clickable(
            interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = close
        ))
        Column(
            Modifier.statusBarsPadding().imePadding().widthIn(max = 640.dp).fillMaxWidth()
                .fillMaxHeight(0.82f)
                .background(palette.background, RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp))
                .navigationBarsPadding().padding(horizontal = 18.dp)
        ) {
            Box(Modifier.padding(top = 10.dp).size(36.dp, 4.dp)
                .background(Color(0xFFD3D2E1), tile).align(Alignment.CenterHorizontally))
            Row(Modifier.fillMaxWidth().height(68.dp), verticalAlignment = Alignment.CenterVertically) {
                Image(painterResource(R.drawable.otter), null, Modifier.size(37.dp))
                Spacer(Modifier.width(10.dp))
                Text("Otter", fontSize = 24.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.7).sp)
                Spacer(Modifier.weight(1f))
                IconButton(close) { Icon(Icons.Default.Close, "关闭") }
            }
            SelectionSheet(vm, copy, replace)
        }
    }
}
