package io.github.ylw510.otter

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config as SdkConfig
import java.io.ByteArrayOutputStream
import java.net.URL
import javax.net.ssl.HttpsURLConnection

@RunWith(RobolectricTestRunner::class)
@SdkConfig(sdk = [35])
class ModelClientTest {
    private class Stub(url: URL, private val status: Int, private val body: String) : HttpsURLConnection(url) {
        val sink = ByteArrayOutputStream()
        var closed = false
        override fun getResponseCode() = status
        override fun getOutputStream() = sink
        override fun getInputStream() = body.byteInputStream()
        override fun getCipherSuite() = "test"
        override fun getLocalCertificates() = null
        override fun getServerCertificates() = null
        override fun disconnect() { closed = true }
        override fun usingProxy() = false
        override fun connect() = Unit
    }

    private val config = Config(provider = Provider.OpenAI, key = "fake-test-token")

    @Test fun lookupUsesBundledPromptAndSendsSentence() {
        val stub = Stub(config.endpoint(), 200,
            """{"choices":[{"message":{"content":"go all out 在这里指竭尽全力"}}]}""")
        val client = ModelClient(RuntimeEnvironment.getApplication()) { stub }
        val sentence = "They go all out to make guests feel welcome."
        val result = client.request(config, Query(true, "out", sentence))
        assertEquals("go all out 在这里指竭尽全力", result.single())
        assertTrue(stub.closed)
        assertEquals("POST", stub.requestMethod)
        assertEquals("Bearer fake-test-token", stub.getRequestProperty("Authorization"))
        val data = JSONObject(stub.sink.toString("UTF-8"))
        assertFalse(data.toString().contains(config.key))
        val messages = data.getJSONArray("messages")
        assertTrue(messages.getJSONObject(0).getString("content").contains("context", true))
        assertEquals(sentence, JSONObject(messages.getJSONObject(1).getString("content")).getString("sentence"))
    }

    @Test fun redirectsAndErrorBodiesAreNeverUsed() {
        for (status in listOf(302, 401, 402, 429, 500)) {
            val stub = Stub(config.endpoint(), status, "private server response")
            val client = ModelClient(RuntimeEnvironment.getApplication()) { stub }
            val error = assertThrows(ModelError::class.java) { client.request(config, Query(false, "hello")) }
            assertFalse(stub.instanceFollowRedirects)
            assertTrue(stub.closed)
            assertFalse(error.message.orEmpty().contains("private"))
        }
    }

    @Test fun separatePhraseContextAndRewrite() {
        val draft = Draft("go all out", lookup = true, context = "We go all out.", addContext = true)
        assertEquals(Query(true, "go all out", "We go all out."), draft.query())
        assertEquals(Query(false, "go all out"), draft.copy(lookup = false).query())
    }
}
