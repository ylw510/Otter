package io.github.ylw510.otter

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config as SdkConfig

@RunWith(RobolectricTestRunner::class)
@SdkConfig(sdk = [35])
class OtterTest {
    @Test fun contextTravelsSeparately() {
        val sentence = "They go all out to make sure you have a good experience."
        val query = Query(true, "out", sentence)
        val json = query.payload("model", "system").getJSONArray("messages")
        val data = JSONObject(json.getJSONObject(1).getString("content"))
        assertEquals("out", data.getString("text"))
        assertEquals(sentence, data.getString("sentence"))
        assertFalse(json.getJSONObject(0).getString("content").contains(sentence))
    }

    @Test fun vocabularySeparatesDifferentSenses() {
        val app = RuntimeEnvironment.getApplication()
        app.deleteDatabase("vocabulary.db")
        Vocabulary(app).use { db ->
            val a = Word("bank", "Near the river bank", "河岸")
            val b = Word("bank", "The bank approved the loan.", "银行")
            db.save(a)
            db.save(b)
            db.save(b)
            assertEquals(listOf(a, b), db.pending().values.toList())
            db.acknowledge(db.pending().filterValues { it == b }.keys.toList())
            assertEquals(listOf(a), db.pending().values.toList())
        }
    }

    @Test fun endpointAndKeyValidation() {
        val cfg = Config(Provider.Custom, "https://example.org/v1", "m", "key")
        assertEquals("https://example.org/v1/chat/completions", cfg.endpoint().toString())
        assertEquals(cfg.endpoint().toString(), cfg.copy(base = cfg.endpoint().toString()).endpoint().toString())
        for (bad in listOf("http://host", "https://secret@host", "https://host/?q=x", "https://host/#f")) {
            assertThrows(IllegalArgumentException::class.java) { cfg.copy(base = bad).validate() }
        }
        assertThrows(IllegalArgumentException::class.java) { cfg.copy(key = "a\nb").validate() }
    }

    @Test fun rewriteRequiresAllFourStyles() {
        val query = Query(false, "你好")
        fun response(data: JSONObject) = JSONObject().put("choices", org.json.JSONArray()
            .put(JSONObject().put("message", JSONObject().put("content", "```json\n$data\n```")))).toString()
        val data = JSONObject(styles)
        assertEquals(styles.values.toList(), query.parse(response(data)))
        data.remove("casual")
        assertThrows(org.json.JSONException::class.java) { query.parse(response(data)) }
    }
}
