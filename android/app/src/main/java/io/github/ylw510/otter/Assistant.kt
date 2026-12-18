package io.github.ylw510.otter

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class Page(val title: String) { Write("助手"), Book("生词本"), Settings("设置"), Overlay("X 划词悬浮窗") }

val englishToken = Regex("[a-zA-Z]+(?:['’-][a-zA-Z]+)*")

data class Draft(
    val text: String = "",
    val lookup: Boolean = false,
    val target: String = "",
    val context: String = "",
    val addContext: Boolean = false
) {
    val singleWord get() = englishToken.matches(text.trim())

    fun query(): Query {
        val source = text.trim()
        if (!lookup) return Query(false, source)
        if (singleWord || addContext) return Query(true, source, context.trim())
        return if (target.isBlank()) Query(true, source)
        else Query(true, target.trim(), source)
    }
}

class Assistant(app: Application) : AndroidViewModel(app) {
    private val storage = SettingsStore(app)
    private val client = ModelClient(app)
    private val db = Vocabulary(app)
    private var request: Job? = null
    var initialized = false
        private set
    var page by mutableStateOf(Page.Write)
        private set
    var config by mutableStateOf(Config())
        private set
    var ready by mutableStateOf(false)
        private set
    var draft by mutableStateOf(Draft())
        private set
    var answers by mutableStateOf(emptyList<String>())
        private set
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf("")
        private set
    var settingsError by mutableStateOf("")
        private set
    var words by mutableStateOf(emptyList<Word>())
        private set
    var bookError by mutableStateOf("")
        private set

    init {
        viewModelScope.launch {
            try {
                config = withContext(Dispatchers.IO) { storage.load() }
            } catch (_: Exception) {
                settingsError = "本机密钥读取失败，请重新配置"
            }
            ready = true
        }
    }

    fun initialize(text: String, lookup: Boolean) {
        if (initialized) return
        initialized = true
        if (lookup && Regex("https?://\\S+", RegexOption.IGNORE_CASE).matches(text.trim())) {
            draft = Draft(lookup = true)
            error = "只收到了链接。请复制帖子正文或原句，再粘贴查词。"
        } else {
            draft = Draft(text, lookup = lookup)
        }
    }

    fun edit(next: Draft) {
        request?.cancel()
        busy = false
        answers = emptyList()
        error = ""
        draft = next
    }

    fun open(next: Page) {
        page = next
        if (next == Page.Book) updateBook()
    }

    fun saveSettings(next: Config?) {
        if (!ready) return
        settingsError = ""
        ready = false
        viewModelScope.launch {
            try {
                withContext(Dispatchers.IO) {
                    if (next == null) storage.clear() else storage.save(next)
                }
                config = next ?: Config()
                edit(draft)
                open(Page.Write)
            } catch (e: IllegalArgumentException) {
                settingsError = e.message ?: "请检查输入"
            } catch (_: Exception) {
                settingsError = "无法保存设置，请检查设备密钥库"
            } finally {
                ready = true
            }
        }
    }

    fun generate() {
        if (!ready || busy) return
        val query = draft.query()
        if (query.text.isBlank() || query.text.length > 5000 || query.sentence.length > 5000) {
            error = "请输入 1 到 5000 个字符，原句最多 5000 个字符"
            return
        }
        if (config.key.isEmpty()) {
            open(Page.Settings)
            return
        }
        val current = config
        busy = true
        error = ""
        answers = emptyList()
        request = viewModelScope.launch {
            try {
                answers = withContext(Dispatchers.IO) { client.request(current, query) }
                if (query.lookup) updateBook()
            } catch (e: CancellationException) {
                throw e
            } catch (e: ModelError) {
                ensureActive()
                error = e.message.orEmpty()
            } catch (_: Exception) {
                ensureActive()
                error = "生成失败，请检查设置或重试"
            }
            busy = false
        }
    }

    fun updateBook(save: Word? = null, remove: Word? = null) {
        viewModelScope.launch {
            try {
                words = withContext(Dispatchers.IO) {
                    save?.let(db::save)
                    remove?.let(db::remove)
                    db.list()
                }
                bookError = ""
            } catch (_: Exception) {
                bookError = "生词本操作失败，请重试"
            }
        }
    }

    override fun onCleared() = db.close()
}
