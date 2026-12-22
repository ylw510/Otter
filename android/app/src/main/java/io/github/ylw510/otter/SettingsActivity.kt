package io.github.ylw510.otter

import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

class ModelSettingsActivity : SettingsActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        super.onCreate(savedInstanceState)
    }

    @Composable
    override fun Screen(vm: Assistant) {
        LaunchedEffect(vm.settingsSaved) { if (vm.settingsSaved) finish() }
        ModelSettings(vm)
    }
}

class OverlaySettingsActivity : SettingsActivity() {
    @Composable
    override fun Screen(vm: Assistant) = XOverlaySettings(vm)
}

abstract class SettingsActivity : ComponentActivity() {
    private val vm by viewModels<Assistant>()

    @Composable
    protected abstract fun Screen(vm: Assistant)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            MaterialTheme(colorScheme = palette) {
                Box(Modifier.fillMaxSize().background(palette.background), contentAlignment = Alignment.TopCenter) {
                    Column(Modifier.safeDrawingPadding().widthIn(max = 640.dp).fillMaxWidth().padding(horizontal = 18.dp)) {
                        TextButton({ finish() }) { Text("‹ 返回") }
                        Screen(vm)
                    }
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        vm.refreshConfig()
    }
}
