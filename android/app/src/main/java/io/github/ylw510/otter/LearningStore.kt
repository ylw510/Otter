package io.github.ylw510.otter

import android.content.Context
import androidx.core.content.edit
import android.util.AtomicFile
import android.util.Base64
import org.json.JSONObject
import java.io.File
import java.io.FileNotFoundException

internal const val MAX_DB_BYTES = 16 * 1024 * 1024

internal class LearningStore(context: Context) {
    private val prefs = context.getSharedPreferences("learning", Context.MODE_PRIVATE)
    private val model = context.getSharedPreferences("model", Context.MODE_PRIVATE)
    private val store = AtomicFile(File(context.filesDir, "learning.db"))
    private val daily = AtomicFile(File(context.filesDir, "learning-daily.db"))
    private var loaded: Long? = null

    // Multiple Android tasks can have a learning screen open. A stale screen
    // must reload the last durable state before it can write again.
    companion object {
        private val lock = Any()
        private var generation = 0L
        private val header = "SQLite format 3\u0000".toByteArray()
    }

    val autoSave get() = prefs.getBoolean("autoSave", true)
    val profile get() = if (model.contains("token")) model.getString("profile", "legacy") else ""

    fun preferences(): JSONObject = JSONObject()
        .put("profile", profile)
        .put("provider", model.getString("provider", "DeepSeek")?.lowercase())
        .put("model", model.getString("model", Config().model))
        .put("base", model.getString("base", Config().base))
        .put("autoSave", autoSave)
        .put("backup", prefs.getBoolean("backup", false))

    fun configure(settings: JSONObject) {
        val cache = LookupCache(prefs)
        if (settings.optBoolean("clear")) return cache.clear()
        prefs.edit {
            putBoolean("backup", settings.getBoolean("backup"))
            putBoolean("autoSave", settings.getBoolean("autoSave"))
            putInt("days", settings.getInt("days").coerceIn(1, 365))
            putInt("limit", settings.getInt("limit").coerceIn(1, 2000))
        }
        cache.trim()
    }

    fun cache() = LookupCache(prefs)

    fun load(): String? = synchronized(lock) {
        loaded = null
        val value = try {
            Base64.encodeToString(store.readFully().also { require(it.isNotEmpty()) }, Base64.NO_WRAP)
        } catch (_: FileNotFoundException) {
            if (store.baseFile.exists()) return null
            ""
        } catch (_: Exception) {
            return null
        }
        loaded = generation
        value
    }

    fun snapshot(): String = synchronized(lock) {
        Base64.encodeToString(daily.readFully(), Base64.NO_WRAP)
    }

    private fun AtomicFile.writeBytes(data: ByteArray) {
        val stream = startWrite()
        try {
            stream.write(data)
            stream.fd.sync()
            finishWrite(stream)
        } catch (e: Exception) {
            failWrite(stream)
            throw e
        }
    }

    fun commit(encoded: String): Boolean = synchronized(lock) {
        if (loaded != generation || encoded.length > MAX_DB_BYTES * 4 / 3 + 4) return false
        runCatching {
            val bytes = Base64.decode(encoded, Base64.NO_WRAP)
            require(bytes.size in 512..MAX_DB_BYTES && bytes.copyOf(header.size).contentEquals(header))
            if (prefs.getBoolean("backup", false) &&
                System.currentTimeMillis() - daily.baseFile.lastModified() >= 86_400_000L) {
                daily.writeBytes(if (store.baseFile.exists()) store.readFully() else bytes)
            }
            store.writeBytes(bytes)
            loaded = ++generation
        }.isSuccess
    }
}
