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
    private val learning = LearningStore(app)
    private var profile = ""
    private var request: Job? = null
    var initialized = false
        private set
    var settingsSaved by mutableStateOf(false)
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
    var saved by mutableStateOf<Word?>(null)
        private set
    var cached by mutableStateOf(false)
        private set
    var bookError by mutableStateOf("")
        private set

    init { loadConfig() }

    fun refreshConfig() {
        if (ready && profile != learning.profile) {
            edit(draft)
            loadConfig()
        }
    }

    private fun loadConfig() {
        ready = false
        settingsError = ""
        viewModelScope.launch {
            try {
                profile = learning.profile.orEmpty()
                config = withContext(Dispatchers.IO) { storage.load() }
            } catch (_: Exception) {
                config = Config()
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
        saved = null
        bookError = ""
        draft = next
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
                profile = learning.profile.orEmpty()
                config = next ?: Config()
                settingsSaved = true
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
            error = "请先配置模型与 API Key"
            return
        }
        val current = config
        val previous = answers.isNotEmpty()
        val identity = profile
        cached = false
        busy = true
        error = ""
        answers = emptyList()
        request = viewModelScope.launch {
            try {
                val cache = learning.cache()
                val hit = withContext(Dispatchers.IO) {
                    if (query.lookup && !previous) cache.get(identity, query) else null
                }
                cached = hit != null
                answers = if (hit != null) listOf(hit) else withContext(Dispatchers.IO) {
                    client.request(current, query).also {
                        if (query.lookup) runCatching { cache.put(identity, query, it.first()) }
                    }
                }
                if (query.lookup && learning.autoSave) saveWord(Word(query.text, query.sentence, answers.first()))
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

    fun saveWord(word: Word) {
        viewModelScope.launch {
            try {
                withContext(Dispatchers.IO) { db.save(word) }
                saved = word
                bookError = ""
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                bookError = "收藏失败，请重试"
            }
        }
    }

    override fun onCleared() = db.close()
}
