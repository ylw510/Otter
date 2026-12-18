package io.github.ylw510.otter

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
fun Settings(vm: Assistant) {
    var form by remember(vm.config) { mutableStateOf(vm.config) }
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text("模型直连", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        Hint("使用服务商的 API Key，按其规则计费。密钥通过 Android 密钥库加密，仅保存在本机。")
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Provider.entries.forEach { item ->
                FilterChip(form.provider == item, {
                    if (item != form.provider) form = if (item == vm.config.provider) vm.config else Config(item)
                }, label = { Text(item.label, fontSize = 13.sp) })
            }
        }
        if (form.provider == Provider.Custom) {
            Field(form.base, "兼容 OpenAI 的 HTTPS 地址", "https://example.com/v1") {
                form = form.copy(base = it, key = "")
            }
            Hint("仅使用可信服务。更换地址后需要重新填写密钥。")
        }
        OutlinedTextField(form.key, { form = form.copy(key = it) },
            label = { Text("API Key") }, modifier = Modifier.fillMaxWidth(),
            singleLine = true, visualTransformation = PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password), shape = tile)
        ModelPicker(form) { form = form.copy(model = it) }
        Problem(vm.settingsError)
        Button({ vm.saveSettings(form.copy(base = form.base.trim(), key = form.key.trim(), model = form.model.trim())) },
            enabled = vm.ready, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp), shape = tile) {
            Text("保存设置")
        }
        Hint("普通模式点击生成才发送文字。X 自动翻译模式会在选词后发送选词和原句。")
        OutlinedButton({ vm.open(Page.Overlay) }, modifier = Modifier.fillMaxWidth()) {
            Text("设置 X 划词悬浮窗")
        }
        if (vm.config.key.isNotEmpty() || vm.settingsError.isNotBlank()) {
            TextButton({ vm.saveSettings(null) }, enabled = vm.ready) { Text("清除本机模型配置", color = palette.error) }
        }
    }
}

@Composable
fun Book(vm: Assistant) {
    var filter by remember { mutableStateOf("") }
    var deleting by remember { mutableStateOf<Word?>(null) }
    val matches = remember(vm.words, filter) {
        vm.words.filter { word ->
            listOf(word.text, word.sentence, word.explanation).any { it.contains(filter.trim(), true) }
        }
    }
    LazyColumn(Modifier.fillMaxWidth(), contentPadding = PaddingValues(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item {
            Text("生词本  ·  ${vm.words.size}", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        }
        item { Field(filter, "搜索收藏", "单词、原句或中文释义") { filter = it } }
        if (vm.bookError.isNotEmpty()) item { Problem(vm.bookError) }
        if (matches.isEmpty()) item {
            Hint(if (vm.words.isEmpty()) "在「语境查词」里点收藏，就能在这里复习单词和原句。" else "没有找到相关词条")
        }
        items(matches) { word ->
            Surface(shape = tile, modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(word.text, Modifier.weight(1f), fontWeight = FontWeight.Bold, color = palette.primary)
                        IconButton({ deleting = word }) { Icon(Icons.Default.Delete, "删除收藏") }
                    }
                    if (word.sentence.isNotEmpty()) Hint(word.sentence)
                    SelectionContainer { Text(word.explanation) }
                }
            }
        }
    }
    deleting?.let { word ->
        AlertDialog(onDismissRequest = { deleting = null }, title = { Text("删除这条收藏？") },
            text = { Text(word.text, maxLines = 3) },
            confirmButton = { TextButton({ vm.updateBook(remove = word); deleting = null }) { Text("删除") } },
            dismissButton = { TextButton({ deleting = null }) { Text("取消") } })
    }
}
