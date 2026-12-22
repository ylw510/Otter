package io.github.ylw510.otter

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class SettingsStore(context: Context) {
    private val prefs = context.getSharedPreferences("model", Context.MODE_PRIVATE)
    private val alias = "otter-api"

    private fun cipher() = Cipher.getInstance("AES/GCM/NoPadding")

    private fun secret(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(alias, null) as? SecretKey)?.let { return it }
        val purposes = KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        val spec = KeyGenParameterSpec.Builder(alias, purposes)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build()
        return KeyGenerator.getInstance("AES", "AndroidKeyStore").run {
            init(spec)
            generateKey()
        }
    }

    fun save(config: Config) {
        config.validate()
        val cipher = cipher()
        cipher.init(Cipher.ENCRYPT_MODE, secret())
        cipher.updateAAD(config.endpoint().toString().toByteArray())
        val encrypted = cipher.doFinal(config.key.toByteArray())
        check(prefs.edit().putString("provider", config.provider.name)
            .putString("base", config.base).putString("model", config.model)
            .putString("profile", java.util.UUID.randomUUID().toString())
            .putString("iv", Base64.encodeToString(cipher.iv, Base64.NO_WRAP))
            .putString("token", Base64.encodeToString(encrypted, Base64.NO_WRAP)).commit())
    }

    fun load(): Config {
        val token = prefs.getString("token", null) ?: return Config()
        val config = Config(Provider.valueOf(prefs.getString("provider", null)!!),
            prefs.getString("base", null)!!, prefs.getString("model", null)!!)
        val cipher = cipher()
        val iv = Base64.decode(prefs.getString("iv", null)!!, Base64.NO_WRAP)
        cipher.init(Cipher.DECRYPT_MODE, secret(), GCMParameterSpec(128, iv))
        cipher.updateAAD(config.endpoint().toString().toByteArray())
        return config.copy(key = cipher.doFinal(Base64.decode(token, Base64.NO_WRAP)).decodeToString())
    }

    fun clear() {
        check(prefs.edit().clear().commit())
    }
}

data class Word(val text: String, val sentence: String, val explanation: String)

class Vocabulary(context: Context) : SQLiteOpenHelper(context, "vocabulary.db", null, 2) {
    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("""CREATE TABLE words (
            id INTEGER PRIMARY KEY AUTOINCREMENT, word TEXT NOT NULL, sentence TEXT NOT NULL,
            explanation TEXT NOT NULL, UNIQUE(word, sentence))""")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        db.execSQL("ALTER TABLE words RENAME TO old_words")
        onCreate(db)
        db.execSQL("INSERT INTO words SELECT * FROM old_words")
        db.execSQL("DROP TABLE old_words")
    }

    fun save(word: Word) {
        val values = ContentValues().apply {
            put("word", word.text)
            put("sentence", word.sentence)
            put("explanation", word.explanation)
        }
        check(writableDatabase.insertWithOnConflict("words", null, values, SQLiteDatabase.CONFLICT_REPLACE) != -1L)
    }

    // IDs must never be reused. An X capture can arrive between read and acknowledgement.
    fun pending(): Map<Long, Word> = readableDatabase.rawQuery(
        "SELECT id,word,sentence,explanation FROM words ORDER BY id LIMIT 64", null
    ).use { cursor ->
        buildMap {
            while (cursor.moveToNext()) {
                put(cursor.getLong(0), Word(cursor.getString(1), cursor.getString(2), cursor.getString(3)))
            }
        }
    }

    fun acknowledge(ids: List<Long>) {
        require(ids.size in 1..64)
        val params = ids.joinToString(",") { "?" }
        writableDatabase.delete("words", "id IN ($params)", ids.map(Long::toString).toTypedArray())
    }
}
