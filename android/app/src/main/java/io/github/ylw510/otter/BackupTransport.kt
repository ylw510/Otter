package io.github.ylw510.otter

import android.util.Base64
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.net.URI
import java.net.URL
import javax.net.ssl.HttpsURLConnection

private const val MAX_FILE_BYTES = MAX_DB_BYTES + 51 // OTTER01 header, salt, IV and authentication tag

internal fun InputStream.readBackup(): ByteArray {
    val result = ByteArrayOutputStream()
    val buffer = ByteArray(8192)
    while (true) {
        val count = read(buffer)
        if (count < 0) break
        if (result.size() + count > MAX_FILE_BYTES) throw ModelError("词库文件超过 16 MB")
        result.write(buffer, 0, count)
    }
    return result.toByteArray()
}

// Only version-checked writes of encrypted Otter snapshots are allowed.
// The passphrase and model credentials are never part of this request.
internal class BackupTransport(
    private val connect: (URL) -> HttpsURLConnection = { it.openConnection() as HttpsURLConnection }
) {
    fun request(args: JSONObject): JSONObject {
        val uri = URI(args.getString("url"))
        require(uri.scheme == "https" && !uri.host.isNullOrBlank() &&
            uri.userInfo == null && uri.fragment == null && uri.path.endsWith(".otter"))
        val method = args.getString("method")
        require(method == "GET" || method == "PUT")
        val auth = args.optString("auth")
        require(auth.isEmpty() || auth.matches(Regex("Basic [a-zA-Z0-9+/]+=*")))
        val connection = connect(uri.toURL())
        try {
            connection.apply {
                instanceFollowRedirects = false
                useCaches = false
                connectTimeout = 15000
                readTimeout = 45000
                requestMethod = method
                if (auth.isNotEmpty()) setRequestProperty("Authorization", auth)
                if (method == "PUT") {
                    val data = Base64.decode(args.getString("data"), Base64.NO_WRAP)
                    require(data.size in 51..MAX_FILE_BYTES && data.decodeToString(0, 7) == "OTTER01")
                    val etag = args.getString("condition")
                    if (etag == "*") setRequestProperty("If-None-Match", "*")
                    else {
                        require(etag.length >= 3 && etag.first() == '"' && etag.last() == '"' &&
                            etag.substring(1, etag.lastIndex).all { it.code in 33..126 && it != '"' })
                        setRequestProperty("If-Match", etag)
                    }
                    setRequestProperty("Content-Type", "application/octet-stream")
                    doOutput = true
                    setFixedLengthStreamingMode(data.size)
                    outputStream.use { it.write(data) }
                }
            }
            val status = connection.responseCode
            val response = JSONObject().put("status", status)
            if (method == "GET" && status == 200) {
                val data = connection.inputStream.use { it.readBackup() }
                response.put("data", Base64.encodeToString(data, Base64.NO_WRAP))
                response.put("etag", connection.getHeaderField("ETag"))
            }
            return response
        } finally {
            connection.disconnect()
        }
    }
}
