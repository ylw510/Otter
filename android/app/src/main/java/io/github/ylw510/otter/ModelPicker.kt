package io.github.ylw510.otter

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ModelPicker(form: Config, select: (String) -> Unit) {
    val context = LocalContext.current.applicationContext
    val focus = LocalFocusManager.current
    var manual by remember(form.provider) { mutableStateOf(form.model !in form.provider.models) }
    // Changing credentials cancels the old refresh and drops that account's model list.
    key(form.provider, form.base, form.key) {
        val scope = rememberCoroutineScope()
        var expanded by remember { mutableStateOf(false) }
        var loading by remember { mutableStateOf(false) }
        var failure by remember { mutableStateOf("") }
        var remote by remember { mutableStateOf<List<String>?>(null) }
        val choices = remote ?: form.provider.models
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            ExposedDropdownMenuBox(
                expanded = expanded,
                onExpandedChange = { expanded = it }
            ) {
                OutlinedTextField(
                    value = if (manual) "手动输入模型 ID" else form.model,
                    onValueChange = {},
                    readOnly = true,
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth().menuAnchor(MenuAnchorType.PrimaryNotEditable),
                    label = { Text("模型名称") },
                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded) },
                    shape = tile
                )
                ExposedDropdownMenu(expanded, onDismissRequest = { expanded = false },
                    modifier = Modifier.heightIn(max = 310.dp)) {
                    choices.forEach { id ->
                        DropdownMenuItem(text = { Text(id) }, onClick = {
                            manual = false
                            select(id)
                            expanded = false
                        })
                    }
                    DropdownMenuItem(text = { Text("手动输入模型 ID", color = palette.primary) }, onClick = {
                        manual = true
                        expanded = false
                    })
                }
            }
            if (manual) {
                Field(form.model, "模型 ID", "支持 Chat Completions 的模型") { select(it) }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.weight(1f)) {
                    Hint(when {
                        remote != null -> "已获取 ${choices.size} 个模型，请确认支持对话"
                        choices.isEmpty() -> "填好地址和密钥后可刷新"
                        else -> "当前为预设列表"
                    })
                }
                TextButton(onClick = {
                    focus.clearFocus()
                    failure = ""
                    loading = true
                    scope.launch {
                        try {
                            val request = form.copy(key = form.key.trim())
                            remote = withContext(Dispatchers.IO) { ModelClient(context).models(request) }
                            expanded = true
                        } catch (e: CancellationException) {
                            throw e
                        } catch (e: ModelError) {
                            failure = e.message.orEmpty()
                        } catch (e: IllegalArgumentException) {
                            failure = e.message.orEmpty()
                        } catch (_: Exception) {
                            failure = "获取失败，请检查地址与密钥或手动输入模型 ID"
                        } finally {
                            loading = false
                        }
                    }
                }, enabled = !loading) { Text(if (loading) "获取中…" else "刷新列表") }
            }
            Problem(failure)
            if (remote != null && form.model !in choices && form.model.isNotBlank()) {
                Hint("当前模型未在返回列表中，请重新选择或确认模型 ID。")
            }
        }
    }
}
