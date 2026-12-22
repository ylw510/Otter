package io.github.ylw510.otter

import android.app.Application
import android.content.Context
import android.util.Base64
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config as SdkConfig

@RunWith(RobolectricTestRunner::class)
@SdkConfig(sdk = [35])
class LearningTest {
    private val app: Application get() = RuntimeEnvironment.getApplication()
    private val store get() = LearningStore(app)
    private val settings = JSONObject("""{"autoSave":false,"backup":true,"limit":1,"days":7}""")

    @Before fun clean() {
        app.deleteDatabase("vocabulary.db")
        app.deleteFile("learning.db")
        app.deleteFile("learning-daily.db")
        app.getSharedPreferences("learning", Context.MODE_PRIVATE).edit().clear().commit()
    }

    @Test fun upgradeAndConcurrentCaptureDoNotLoseAnEntry() {
        app.openOrCreateDatabase("vocabulary.db", Context.MODE_PRIVATE, null).use { db ->
            db.execSQL("""CREATE TABLE words (id INTEGER PRIMARY KEY, word TEXT NOT NULL,
                sentence TEXT NOT NULL, explanation TEXT NOT NULL, UNIQUE(word, sentence))""")
            db.execSQL("INSERT INTO words VALUES(1, 'bank', 'On the bank', '河岸')")
            db.version = 1
        }
        Vocabulary(app).use { db ->
            val pending = db.pending()
            val old = pending.values.single()
            assertEquals("河岸", old.explanation)
            db.save(old.copy(explanation = "岸边"))
            db.acknowledge(pending.keys.toList())
            assertEquals("岸边", db.pending().values.single().explanation)
            val ids = db.pending().keys.toList()
            db.acknowledge(ids)
            db.save(old)
            db.acknowledge(ids)
            assertEquals(old, db.pending().values.single())
        }
    }

    private fun encoded(marker: Int): String {
        val bytes = ByteArray(512)
        "SQLite format 3\u0000".toByteArray().copyInto(bytes)
        bytes[511] = marker.toByte()
        return Base64.encodeToString(bytes, Base64.NO_WRAP)
    }

    @Test fun staleOrInvalidSnapshotCannotOverwriteDurableData() {
        val first = store
        val second = store
        assertFalse(first.commit(encoded(0)))
        assertEquals("", first.load())
        assertEquals("", second.load())
        assertTrue(first.commit(encoded(1)))
        assertFalse(second.commit(encoded(2)))
        assertFalse(first.commit("invalid"))
        assertEquals(encoded(1), second.load())
        second.configure(settings)
        assertTrue(second.commit(encoded(2)))
        assertEquals(encoded(2), store.load())
        assertEquals(encoded(1), store.snapshot())
    }

    @Test fun modelCredentialsNeverEnterLearningPreferences() {
        app.getSharedPreferences("model", Context.MODE_PRIVATE).edit()
            .putString("token", "secret-data").putString("iv", "private-iv")
            .putString("profile", "identity").commit()
        val prefs = store.preferences()
        assertEquals("identity", prefs.getString("profile"))
        assertFalse(prefs.has("token"))
        assertFalse(prefs.has("iv"))
        assertFalse(prefs.toString().contains("secret-data"))
    }

    @Test fun cacheSeparatesContextsAndProfilesAndCanBeCleared() {
        val local = store
        val cache = local.cache()
        val a = Query(true, "bank", "river bank")
        val b = Query(true, "bank", "bank account")
        cache.put("a", a, "河岸")
        assertNull(cache.get("a", b))
        assertNull(cache.get("b", a))
        assertEquals("河岸", cache.get("a", a))
        local.configure(settings)
        assertFalse(store.autoSave)
        cache.put("a", b, "银行")
        assertEquals(1, listOfNotNull(cache.get("a", a), cache.get("a", b)).size)
        local.configure(JSONObject("""{"clear":true}"""))
        assertNull(cache.get("a", a))
        assertNull(cache.get("a", b))
        assertFalse(store.autoSave)
    }

    @Test fun onlyBundledLearningFilesAreServed() {
        val client = LearningAssets(app.assets)
        val html = client.response(LEARNING_PAGE)
        assertEquals("text/html", html.mimeType)
        val forms = client.response("$LEARNING_ORIGIN/phonetics/inflections.bin")
        forms.data.use { stream ->
            assertEquals(0x1f, stream.read())
            assertEquals(0x8b, stream.read())
        }
        assertTrue(html.data.bufferedReader().use { it.readText() }.contains("Content-Security-Policy"))
        for (url in listOf("file:///data/data/private", "https://example.com/mobile/panel.html",
            "$LEARNING_ORIGIN/../mobile/panel.html", "$LEARNING_ORIGIN/rewrite.txt",
            "$LEARNING_ORIGIN/assets/%2e%2e/private.js", "$LEARNING_ORIGIN.evil/mobile/panel.html")) {
            assertEquals(403, client.response(url).statusCode)
        }
    }
}
