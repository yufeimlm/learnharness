package com.yufeimlm.learnharness

import android.net.Uri
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.InetAddress
import java.net.URL
import java.nio.charset.StandardCharsets

data class PairResult(
    val ok: Boolean,
    val cookie: String? = null,
    val normalizedUrl: String? = null,
    val error: String? = null,
)

/** Android setup/pairing transport. No speech provider key ever reaches the
 * phone; only the server URL and the HttpOnly LAN device cookie are kept. */
object LanClient {
    private const val CONNECT_TIMEOUT_MS = 5000
    private const val READ_TIMEOUT_MS = 8000

    fun normalizeServerUrl(raw: String): String {
        val text = raw.trim().trimEnd('/')
        require(text.isNotEmpty()) { "请输入电脑上显示的服务器地址。" }
        val withScheme = if (text.contains("://")) text else "http://$text"
        val uri = Uri.parse(withScheme)
        val scheme = uri.scheme?.lowercase()
        require(scheme == "http" || scheme == "https") { "地址必须以 http:// 或 https:// 开头。" }
        require(!uri.host.isNullOrBlank()) { "地址格式不对，例如 http://192.168.1.10:3000。" }
        require(uri.userInfo == null) { "地址里不要包含用户名或密码。" }
        val path = uri.path ?: ""
        require(path.isEmpty() || path == "/") { "请填写服务器根地址，不要带额外路径。" }
        require(uri.query == null && uri.fragment == null) { "服务器地址不要带 ? 或 # 后面的内容。" }
        if (scheme == "http") {
            val host = uri.host!!.trim('[', ']')
            require(isPrivateHost(host)) {
                "为避免配对码在公网明文传输，http 只允许本机或局域网地址；公网地址请使用 HTTPS。"
            }
        }
        return "$scheme://${uri.encodedAuthority}".trimEnd('/')
    }

    /** Cleartext HTTP is intentionally limited to loopback/private/link-local
     * addresses. Hostnames are resolved so a name pointing at the LAN works,
     * while a name pointing at the public internet cannot carry HTTP. */
    fun isPrivateHost(host: String): Boolean {
        val lower = host.lowercase()
        if (lower == "localhost") return true
        if (lower == "10.0.2.2" || lower == "10.0.3.2") return true
        return try {
            val address = InetAddress.getByName(host)
            if (address.isLoopbackAddress || address.isSiteLocalAddress || address.isLinkLocalAddress) return true
            if (address is Inet4Address) {
                val first = address.address[0].toInt() and 0xff
                val second = address.address[1].toInt() and 0xff
                // Carrier-grade NAT (100.64.0.0/10), often used by private LANs.
                if (first == 100 && second in 64..127) return true
            }
            false
        } catch (_: Exception) {
            false
        }
    }

    fun checkHealth(baseUrl: String): String? {
        val connection = (URL("$baseUrl/api/lan/health").openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = CONNECT_TIMEOUT_MS
            readTimeout = READ_TIMEOUT_MS
            instanceFollowRedirects = false
            setRequestProperty("Accept", "application/json")
        }
        try {
            val status = connection.responseCode
            val body = readBody(connection)
            if (status != 200) return "电脑上的 LearnHarness 没有响应正常的健康检查（HTTP $status）。"
            val json = JSONObject(body)
            if (json.optString("app") != "LearnHarness" || !json.optBoolean("ok")) {
                return "这个地址不是 LearnHarness 服务。"
            }
            if (json.optBoolean("lan") != true) {
                return "电脑端的 LearnHarness 没有开启局域网模式。请在电脑上运行 Start-LearnHarness.cmd，并确认没有使用 LocalOnly。"
            }
            return null
        } finally {
            connection.disconnect()
        }
    }

    fun pair(baseUrl: String, rawCode: String): PairResult {
        val code = rawCode.filter { !it.isWhitespace() }
        if (!code.matches(Regex("^\\d{8}$"))) return PairResult(false, error = "请输入 8 位数字配对码。")
        val token = baseUrl + "/api/lan/pair"
        val connection = (URL(token).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = CONNECT_TIMEOUT_MS
            readTimeout = READ_TIMEOUT_MS
            instanceFollowRedirects = false
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setRequestProperty("Accept", "application/json")
            setRequestProperty("Origin", baseUrl)
        }
        try {
            val payload = JSONObject().put("code", code).toString().toByteArray(StandardCharsets.UTF_8)
            connection.setFixedLengthStreamingMode(payload.size)
            connection.outputStream.use { it.write(payload) }
            val status = connection.responseCode
            val body = readBody(connection)
            if (status == 200) {
                val setCookie = extractDeviceCookie(connection)
                if (setCookie.isNullOrBlank()) return PairResult(false, error = "电脑端没有返回配对凭据，请重试。")
                return PairResult(true, cookie = setCookie, normalizedUrl = baseUrl)
            }
            val message = when (status) {
                401 -> "配对码不正确或已过期。请在电脑的“设置 → 手机与局域网”中查看当前配对码。"
                429 -> "尝试次数过多或配对码已锁定，请稍后再试，或在电脑上刷新配对码。"
                else -> {
                    val safe = runCatching { JSONObject(body).optString("error") }.getOrNull()
                    "配对失败（HTTP $status）${if (!safe.isNullOrBlank()) "：$safe" else ""}。"
                }
            }
            return PairResult(false, error = message)
        } finally {
            connection.disconnect()
        }
    }

    private fun extractDeviceCookie(connection: HttpURLConnection): String? {
        val headers = connection.headerFields
        val candidates = mutableListOf<String>()
        for ((name, values) in headers) {
            if (name != null && name.equals("Set-Cookie", ignoreCase = true)) {
                candidates.addAll(values.orEmpty())
            }
        }
        connection.getHeaderField("Set-Cookie")?.let { candidates.add(it) }
        for (value in candidates) {
            val first = value.substringBefore(';').trim()
            if (first.startsWith("lh_lan_session=") && first.length > "lh_lan_session=".length) return first
        }
        return null
    }

    private fun readBody(connection: HttpURLConnection): String {
        val stream = runCatching {
            if (connection.responseCode in 200..299) connection.inputStream else connection.errorStream
        }.getOrNull() ?: return ""
        if (stream == null) return ""
        return BufferedReader(InputStreamReader(stream, StandardCharsets.UTF_8)).use { reader ->
            val builder = StringBuilder()
            val buffer = CharArray(4096)
            var total = 0
            while (total < 64 * 1024) {
                val read = reader.read(buffer)
                if (read < 0) break
                builder.append(buffer, 0, read)
                total += read
            }
            builder.toString()
        }
    }
}
