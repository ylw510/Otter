package io.github.ylw510.otter

import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
fun Hint(text: String) {
    Text(text, color = palette.onSurfaceVariant, fontSize = 13.sp, lineHeight = 20.sp)
}

@Composable
fun Problem(message: String) {
    if (message.isNotBlank()) Text(message, color = palette.error, fontSize = 14.sp)
}

@Composable
fun Field(value: String, label: String, placeholder: String, lines: Int = 1, onChange: (String) -> Unit) {
    OutlinedTextField(
        value, onChange, Modifier.fillMaxWidth(), label = { Text(label) },
        placeholder = { Text(placeholder) }, shape = RoundedCornerShape(14.dp),
        singleLine = lines == 1, minLines = lines, maxLines = if (lines == 1) 1 else 7,
        colors = OutlinedTextFieldDefaults.colors(
            unfocusedBorderColor = palette.outlineVariant, unfocusedContainerColor = Color.White,
            focusedContainerColor = Color.White
        )
    )
}

@Composable
fun Writer(vm: Assistant, copy: (String) -> Unit, replace: ((String) -> Unit)?) {
    val draft = vm.draft
    val focus = LocalFocusManager.current
    val context = LocalContext.current
    val scroll = rememberScrollState()
    LaunchedEffect(vm.answers) { scroll.scrollTo(0) }
    Column(Modifier.fillMaxWidth().verticalScroll(scroll).padding(bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)) {
        if (vm.answers.isNotEmpty()) {
            if (vm.cached) Hint("已使用本机缓存，重新生成可获取新释义")
            Results(vm, copy, replace)
            return@Column
        }
        Row(Modifier.fillMaxWidth().background(Color(0xFFECECF5), tile).padding(4.dp)) {
            listOf("英文改写", "语境查词").forEachIndexed { index, title ->
                val lookup = index == 1
                val selected = draft.lookup == lookup
                Surface(
                    onClick = { if (!selected) vm.edit(draft.copy(lookup = lookup)) },
                    modifier = Modifier.weight(1f), shape = RoundedCornerShape(14.dp),
                    color = if (selected) Color.White else Color.Transparent
                ) {
                    Box(Modifier.height(46.dp), contentAlignment = Alignment.Center) {
                        Text(title, color = if (selected) palette.primary else palette.onSurfaceVariant,
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium)
                    }
                }
            }
        }
        if (draft.lookup) {
            LookupInput(draft, vm::edit)
            if (draft.text.isNotBlank() && !draft.singleWord && draft.text.length <= 100000) {
                OutlinedButton({
                    context.startActivity(Intent(context, LearningActivity::class.java)
                        .putExtra(Intent.EXTRA_TEXT, draft.text))
                }, modifier = Modifier.fillMaxWidth(), shape = tile) { Text("在阅读中心分析这段文字") }
            }
            val query = draft.query()
            if (query.text.length in 1..5000 && query.sentence.length <= 5000) {
                Hint("查词结果会缓存在本机。可在学习中心设置自动收藏和缓存期限。")
                val word = Word(query.text, query.sentence, "")
                TextButton({ vm.saveWord(word) }, enabled = vm.saved != word) {
                    Text(if (vm.saved == word) "已收藏" else "直接收藏到词库（无需联网）")
                }
                Problem(vm.bookError)
            }
        } else {
            Field(draft.text, "原文", "输入中文想法，或粘贴要润色的英文…", 4) {
                vm.edit(Draft(text = it))
            }
            Hint("中文转英文或英文润色，一次生成四种写法。")
        }
        if (draft.text.isBlank()) {
            OutlinedButton({
                val text = context.clipboardText()
                if (text.isBlank()) android.widget.Toast.makeText(context, "请先复制文字", android.widget.Toast.LENGTH_SHORT).show()
                else vm.edit(Draft(text, lookup = draft.lookup))
            }, modifier = Modifier.fillMaxWidth(), shape = tile) { Text("粘贴剪贴板文字") }
        }
        Problem(vm.error)
        val configure = vm.config.key.isEmpty()
        val action = when {
            !vm.ready -> "正在读取设置…"
            vm.busy -> "正在生成…"
            configure -> "配置模型与 API Key"
            !draft.lookup -> "生成四种英文表达"
            draft.query().sentence.isNotEmpty() -> "结合原句解释"
            draft.singleWord -> "查看常见词义"
            else -> "解释所选内容"
        }
        Button(
            onClick = {
                focus.clearFocus()
                if (configure) vm.open(Page.Settings) else vm.generate()
            },
            enabled = vm.ready && !vm.busy && (configure || draft.text.isNotBlank()),
            modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp), shape = tile
        ) {
            if (vm.busy) {
                CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                Spacer(Modifier.width(10.dp))
            }
            Text(action, fontSize = 16.sp)
        }
        if (!configure) Hint("点击生成时，所填内容将发送至 ${vm.config.provider.label} · ${vm.config.model}")
        if (draft.text.isBlank()) {
            FilledTonalButton({
                context.startActivity(Intent(context, LearningActivity::class.java))
            }, modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp), shape = tile) {
                Text("学习中心   ·   词库   阅读   练习   统计")
            }
            OutlinedButton({ vm.open(Page.Overlay) }, modifier = Modifier.fillMaxWidth(), shape = tile) {
                Text("设置 X 划词悬浮窗")
            }
            Surface(shape = tile, color = palette.primaryContainer) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("在其他应用里使用", color = palette.onPrimaryContainer, fontWeight = FontWeight.Bold)
                    Text("选中文字，点「更多 → Otter」或「分享 → Otter」。X 自动弹窗需单独开启。",
                        color = palette.onPrimaryContainer, fontSize = 14.sp)
                    Text("菜单里找不到？复制原句，下拉快捷设置，点「Otter 剪贴板查词」。只在点按后读取一次。",
                        color = palette.onPrimaryContainer, fontSize = 14.sp)
                    TextButton({ context.addLookupTile() }) { Text("添加快捷查词按钮") }
                    TextButton({ vm.edit(if (draft.lookup)
                        Draft("They go all out to make guests feel welcome.", true, "out")
                        else Draft("只是有点好奇，你是怎么学会中文的？")) }) { Text("填入示例  →") }
                }
            }
        }
    }
}

@Composable
private fun LookupInput(draft: Draft, change: (Draft) -> Unit) {
    var preview by remember { mutableStateOf(true) }
    val canTap = !draft.addContext && !draft.singleWord && englishToken.containsMatchIn(draft.text) && draft.text.length <= 1200
    if (preview && canTap) {
        Surface(shape = tile) {
            Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 16.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Hint("点原句中的单词查义")
                    Spacer(Modifier.weight(1f))
                    TextButton({ preview = false }) { Text("编辑原句") }
                }
                val sentence = buildAnnotatedString {
                    append(draft.text)
                    for (match in englishToken.findAll(draft.text)) {
                        val style = if (match.value.equals(draft.target, ignoreCase = true))
                            SpanStyle(palette.primary, background = palette.primaryContainer, fontWeight = FontWeight.Bold)
                        else SpanStyle(color = palette.onSurface)
                        addLink(LinkAnnotation.Clickable(match.value, TextLinkStyles(style)) {
                            change(draft.copy(target = match.value))
                        }, match.range.first, match.range.last + 1)
                    }
                }
                Text(sentence, fontSize = 18.sp, lineHeight = 30.sp,
                    modifier = Modifier.heightIn(max = 190.dp).verticalScroll(rememberScrollState()))
            }
        }
    } else {
        Field(draft.text, "英文单词、短语或原句", "粘贴完整原句，查词更准确", 2) {
            change(draft.copy(text = it, target = ""))
        }
        if (canTap) TextButton({ preview = true }) { Text("在原句中点选单词") }
    }
    if (draft.singleWord || draft.addContext) {
        Field(draft.context, "补充原句（选填）", "粘贴包含这个词或短语的英文句子", 2) {
            change(draft.copy(context = it))
        }
        if (draft.context.isBlank()) Hint("没有原句时，仅解释常见含义。")
        if (draft.addContext) TextButton({ change(draft.copy(addContext = false)) }) { Text("改为在原句中选词") }
    } else if (draft.text.isNotBlank()) {
        Field(draft.target, "想查的词或短语", "例如 go all out，留空解释整段") {
            change(draft.copy(target = it))
        }
        if (draft.target.isBlank()) TextButton({ change(draft.copy(addContext = true)) }) {
            Text("选中的是短语？补充原句")
        }
    }
}

@Composable
private fun Results(vm: Assistant, copy: (String) -> Unit, replace: ((String) -> Unit)?) {
    val query = vm.draft.query()
    Row(verticalAlignment = Alignment.CenterVertically) {
        TextButton({ vm.edit(vm.draft) }) { Text("‹  编辑原文") }
        Spacer(Modifier.weight(1f))
        TextButton(vm::generate) { Text("重新生成") }
    }
    Text(query.text, maxLines = 3, overflow = TextOverflow.Ellipsis, color = palette.onSurfaceVariant)
    if (query.sentence.isNotEmpty()) Hint(query.sentence)
    vm.answers.forEachIndexed { index, answer ->
        Surface(shape = tile, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(horizontal = 16.dp, vertical = 14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(if (query.lookup) "中文释义" else styles.values.elementAt(index),
                    color = palette.primary, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                SelectionContainer { Text(answer, fontSize = 17.sp, lineHeight = 26.sp) }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End,
                    verticalAlignment = Alignment.CenterVertically) {
                    TextButton({ copy(answer) }) { Text("复制") }
                    if (query.lookup) {
                        val word = Word(query.text, query.sentence, answer)
                        val saved = word == vm.saved
                        Button({ vm.saveWord(word) }, enabled = !saved) {
                            Icon(Icons.Default.Star, null, Modifier.size(17.dp))
                            Text(if (saved) " 已收藏" else " 收藏")
                        }
                    } else if (replace != null) {
                        Button({ replace(answer) }) { Text("替换原文") }
                    }
                }
            }
        }
    }
    if (query.lookup) Problem(vm.bookError)
}
