package io.github.ylw510.otter

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.net.URI
import java.net.URL
import java.net.SocketTimeoutException
import java.io.IOException
import javax.net.ssl.HttpsURLConnection

enum class Provider(val label: String, val base: String, val defaultModel: String) {
    DeepSeek("DeepSeek", "https://api.deepseek.com", "deepseek-flash"),
    OpenAI("OpenAI", "https://api.openai.com/v1", "gpt-4.1-mini"),
    Custom("自定义", "", "")
}

data class Config(
    val provider: Provider = Provider.DeepSeek,
    val base: String = provider.base,
    val model: String = provider.defaultModel,
    val key: String = ""
) {
    fun endpoint(): URL {
        val address = if (provider == Provider.Custom) base else provider.base
        val uri = runCatching { URI(address.trim().trimEnd('/')) }.getOrNull()
        require(uri != null && uri.scheme == "https" && !uri.host.isNullOrBlank() &&
            uri.userInfo == null && uri.query == null && uri.fragment == null &&
            (uri.port == -1 || uri.port in 1..65535)) { "请填写有效的 HTTPS 地址，不能包含凭据、参数或片段" }
        val suffix = if (uri.path.endsWith("/chat/completions")) "" else "/chat/completions"
        return URL("$uri$suffix")
    }

    fun validate() {
        endpoint()
        require(model.isNotBlank()) { "请填写模型名称" }
        require(key.matches(Regex("[!-~]+"))) { "请填写有效的 API Key" }
    }
}

val styles = linkedMapOf(
    "casual" to "日常口语", "native" to "地道自然",
    "professional" to "专业得体", "twitter_tech" to "社交短帖"
)

data class Query(val lookup: Boolean, val text: String, val sentence: String = "") {
    fun payload(model: String, prompt: String): JSONObject {
        val system = if (lookup) prompt else prompt + "\nRequired keys: " + styles.keys.joinToString()
        val input = JSONObject().put("text", text)
        if (lookup && sentence.isNotBlank()) input.put("sentence", sentence)
        fun message(role: String, content: String) = JSONObject().put("role", role).put("content", content)
        return JSONObject().put("model", model).put("messages", JSONArray()
            .put(message("system", system)).put(message("user", input.toString())))
    }

    fun parse(response: String): List<String> {
        val content = JSONObject(response).getJSONArray("choices").getJSONObject(0)
            .getJSONObject("message").get("content") as String
        require(content.isNotBlank())
        if (lookup) return listOf(content.trim())
        val json = JSONObject(content.trim().removePrefix("```json").removePrefix("```").removeSuffix("```").trim())
        return styles.keys.map { (json.get(it) as String).trim().also { value -> require(value.isNotEmpty()) } }
    }
}

class ModelError(message: String) : Exception(message)

class ModelClient(
    private val context: Context,
    private val connect: (URL) -> HttpsURLConnection = { it.openConnection() as HttpsURLConnection }
) {
    fun request(config: Config, query: Query): List<String> {
        val file = if (query.lookup) "explain.txt" else "rewrite.txt"
        val prompt = context.assets.open(file).bufferedReader().use { it.readText() }
        val payload = query.payload(config.model, prompt).toString().toByteArray()
        val connection = connect(config.endpoint())
        try {
            connection.apply {
                instanceFollowRedirects = false
                connectTimeout = 15000
                readTimeout = 45000
                requestMethod = "POST"
                doOutput = true
                setFixedLengthStreamingMode(payload.size)
                setRequestProperty("Authorization", "Bearer " + config.key)
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
            connection.outputStream.use { it.write(payload) }
            when (val status = connection.responseCode) {
                in 200..299 -> Unit
                401, 403 -> throw ModelError("请检查 API Key 及模型访问权限（$status）")
                402 -> throw ModelError("模型账户余额不足（402）")
                429 -> throw ModelError("请求受限，请检查额度或稍后再试（429）")
                else -> throw ModelError("请求失败（$status），请检查模型名称和服务地址")
            }
            val response = connection.inputStream.bufferedReader().use { reader ->
                val buffer = CharArray(8192)
                buildString {
                    while (true) {
                        val n = reader.read(buffer)
                        if (n < 0) break
                        if (length + n > 512000) throw ModelError("返回内容过长，请缩短原文")
                        append(buffer, 0, n)
                    }
                }
            }
            return try {
                query.parse(response)
            } catch (_: Exception) {
                throw ModelError("模型返回格式异常，请重试或更换支持 Chat Completions 的模型")
            }
        } catch (_: SocketTimeoutException) {
            throw ModelError("连接超时，请稍后再试")
        } catch (_: IOException) {
            throw ModelError("无法连接模型服务，请检查网络和服务地址")
        } finally {
            connection.disconnect()
        }
    }
}
