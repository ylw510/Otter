package io.github.ylw510.otter

import android.content.Context
import androidx.core.content.edit
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate

// Assistant, X and reader share counters. Keep only daily totals by model.
internal class ModelUsage(context: Context) {
    private val prefs = context.getSharedPreferences("model-usage", Context.MODE_PRIVATE)
    private companion object { val lock = Any() }

    fun rows(): String = prefs.getString("days", null) ?: "[]"

    fun record(config: Config, usage: JSONObject?) = synchronized(lock) {
        val day = LocalDate.now().toString()
        val model = config.provider.name.lowercase() + " / " + config.model
        val previous = JSONArray(rows())
        val other = JSONArray()
        var current = JSONObject().put("model", model).put("day", day)
        for (i in 0 until previous.length()) {
            val row = previous.getJSONObject(i)
            if (row.getString("model") == model && row.getString("day") == day) current = row
            else if (other.length() < 999) other.put(row)
        }
        val input = usage?.optLong("prompt_tokens", -1) ?: -1L
        val output = usage?.optLong("completion_tokens", -1) ?: -1L
        val known = input >= 0 && output >= 0
        current.put("requests", current.optLong("requests") + 1)
            .put("unknown", current.optLong("unknown") + if (known) 0 else 1)
            .put("input", current.optLong("input") + if (known) input else 0)
            .put("output", current.optLong("output") + if (known) output else 0)
        val result = JSONArray().put(current)
        for (i in 0 until other.length()) result.put(other.get(i))
        prefs.edit { putString("days", result.toString()) }
    }
}
