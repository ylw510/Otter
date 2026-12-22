package io.github.ylw510.otter

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale

internal class LearningSpeech(private val context: Context, private val reply: (Int, String?) -> Unit) {
    private val main = Handler(Looper.getMainLooper())
    private var engine: TextToSpeech? = null
    private var ready = false
    private var active: Int? = null
    private var pending: (() -> Unit)? = null
    private val failure = "朗读失败，请检查系统英文语音包"

    fun speak(id: Int, text: String, lang: String, rate: Float) {
        stop()
        active = id
        val start = {
            val voice = checkNotNull(engine)
            val locale = if (lang == "en-GB") Locale.UK else Locale.US
            if (voice.setLanguage(locale) < 0 || voice.setSpeechRate(rate.coerceIn(0.5f, 2f)) < 0 ||
                voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, id.toString()) < 0) finish(id, failure)
        }
        if (ready) return start()
        pending = start
        if (engine != null) return
        engine = TextToSpeech(context) { status ->
            main.post {
                val voice = engine ?: return@post
                if (status != TextToSpeech.SUCCESS) {
                    active?.let { finish(it, failure) }
                    close()
                    return@post
                }
                voice.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(id: String) = Unit
                    override fun onDone(id: String) { main.post { finish(id.toInt(), null) } }
                    @Deprecated("Android TTS callback")
                    override fun onError(id: String) { main.post { finish(id.toInt(), failure) } }
                })
                ready = true
                pending?.invoke()
                pending = null
            }
        }
    }

    private fun finish(id: Int, error: String?) {
        if (active != id) return
        active = null
        reply(id, error)
    }

    fun stop() {
        pending = null
        active?.let { finish(it, "cancelled") }
        engine?.stop()
    }

    fun close() {
        stop()
        engine?.shutdown()
        engine = null
        ready = false
    }
}
