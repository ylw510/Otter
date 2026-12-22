package io.github.ylw510.otter

import android.content.SharedPreferences
import androidx.core.content.edit
import org.json.JSONArray
import java.security.MessageDigest

// Only explicit assistant lookups participate. Neither the API key nor the
// source sentence is written to the cache key.
internal class LookupCache(private val prefs: SharedPreferences) {
    private fun key(profile: String, query: Query): String {
        val input = JSONArray(listOf(profile, query.text, query.sentence)).toString()
        val hash = MessageDigest.getInstance("SHA-256").digest(input.toByteArray())
        return "lookup." + android.util.Base64.encodeToString(hash, android.util.Base64.NO_WRAP)
    }

    private val cutoff get() = System.currentTimeMillis() - prefs.getInt("days", 7) * 86_400_000L

    fun get(profile: String, query: Query): String? {
        val value = prefs.getString(key(profile, query), null) ?: return null
        return value.substringAfter('|').takeIf { (value.substringBefore('|').toLongOrNull() ?: 0L) >= cutoff }
    }

    fun put(profile: String, query: Query, answer: String) {
        if (answer.length > 8192) return
        prefs.edit { putString(key(profile, query), "${System.currentTimeMillis()}|$answer") }
        trim()
    }

    fun clear() = trim(0)
    fun trim(limit: Int = prefs.getInt("limit", 200)) {
        val entries = prefs.all.filterKeys { it.startsWith("lookup.") }
            .mapValues { it.value.toString().substringBefore('|').toLongOrNull() ?: 0L }
        val keep = entries.filterValues { it >= cutoff }.entries.sortedByDescending { it.value }.take(limit)
        val expired = entries.keys - keep.map { it.key }.toSet()
        if (expired.isNotEmpty()) prefs.edit { expired.forEach { remove(it) } }
    }
}
