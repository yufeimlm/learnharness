package com.yufeimlm.learnharness

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(
                colorScheme = lightColorScheme(
                    primary = Color(0xFF2F6FEB),
                    background = Color(0xFFFFFFFF),
                    surface = Color(0xFFFFFFFF),
                ),
            ) {
                LearnHarnessRoot()
            }
        }
    }
}

private const val PREFS = "learnharness_android"
private const val PREF_SERVER_URL = "server_url"

@Composable
private fun LearnHarnessRoot() {
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences(PREFS, Context.MODE_PRIVATE) }
    var serverUrl by remember { mutableStateOf(prefs.getString(PREF_SERVER_URL, null)) }
    var paired by remember { mutableStateOf(!serverUrl.isNullOrBlank()) }
    val bridge = remember { NativeAudioBridge(context.applicationContext) }
    val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        bridge.onPermissionResult(granted)
    }
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_STOP) bridge.interruptForBackground()
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    val forget = {
        prefs.edit().remove(PREF_SERVER_URL).apply()
        CookieManager.getInstance().removeAllCookies(null)
        CookieManager.getInstance().flush()
        serverUrl = null
        paired = false
    }

    if (!paired || serverUrl.isNullOrBlank()) {
        SetupScreen(
            initialUrl = serverUrl.orEmpty(),
            onPaired = { url ->
                prefs.edit().putString(PREF_SERVER_URL, url).apply()
                serverUrl = url
                paired = true
            },
            onForget = if (!serverUrl.isNullOrBlank()) forget else null,
        )
    } else {
        WebScreen(
            serverUrl = serverUrl!!,
            bridge = bridge,
            requestPermission = { permissionLauncher.launch(Manifest.permission.RECORD_AUDIO) },
            onNeedsPairing = { paired = false },
        )
    }
}

@Composable
private fun SetupScreen(
    initialUrl: String,
    onPaired: (String) -> Unit,
    onForget: (() -> Unit)?,
) {
    val context = LocalContext.current
    var url by remember { mutableStateOf(initialUrl.ifBlank { "http://192.168.1.10:3000" }) }
    var code by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .safeDrawingPadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 28.dp),
            verticalArrangement = Arrangement.Center,
        ) {
            Text("LearnHarness", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(8.dp))
            Text("连接电脑上的学习会话", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(8.dp))
            Text(
                "手机和电脑连接同一个 Wi-Fi。在电脑的 LearnHarness 中打开“设置 → 手机与局域网”，填入下面两项。会话、回复和听写内容都保存在电脑上。",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(22.dp))
            OutlinedTextField(
                value = url,
                onValueChange = { url = it; error = null },
                label = { Text("电脑服务器地址") },
                placeholder = { Text("http://192.168.1.10:3000") },
                singleLine = true,
                enabled = !busy,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(12.dp))
            OutlinedTextField(
                value = code,
                onValueChange = { value -> code = value.filter { it.isDigit() }.take(8); error = null },
                label = { Text("8 位配对码") },
                placeholder = { Text("例如 1234 5678") },
                singleLine = true,
                enabled = !busy,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                modifier = Modifier.fillMaxWidth(),
            )
            if (error != null) {
                Spacer(Modifier.height(10.dp))
                Text(error!!, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
            }
            Spacer(Modifier.height(18.dp))
            Button(
                onClick = {
                    if (busy) return@Button
                    if (code.length != 8) {
                        error = "请输入 8 位数字配对码。"
                        return@Button
                    }
                    busy = true
                    error = null
                    scope.launch {
                        try {
                            val normalized = withContext(Dispatchers.IO) { LanClient.normalizeServerUrl(url) }
                            val healthError = withContext(Dispatchers.IO) { LanClient.checkHealth(normalized) }
                            if (healthError != null) {
                                error = healthError
                                return@launch
                            }
                            val result = withContext(Dispatchers.IO) { LanClient.pair(normalized, code) }
                            if (!result.ok || result.cookie == null) {
                                error = result.error ?: "配对失败，请重试。"
                                return@launch
                            }
                            CookieManager.getInstance().setCookie(normalized, result.cookie + "; Path=/")
                            CookieManager.getInstance().flush()
                            onPaired(normalized)
                        } catch (cause: IllegalArgumentException) {
                            error = cause.message ?: "服务器地址格式不正确。"
                        } catch (_: Exception) {
                            error = "无法连接电脑上的 LearnHarness。请确认地址和端口正确、两设备在同一 Wi-Fi、电脑端服务正在运行，并已允许 Windows 防火墙的本地子网访问。"
                        } finally {
                            busy = false
                        }
                    }
                },
                enabled = !busy,
                modifier = Modifier.fillMaxWidth(),
            ) {
                if (busy) {
                    CircularProgressIndicator(
                        modifier = Modifier.height(20.dp),
                        strokeWidth = 2.dp,
                        color = MaterialTheme.colorScheme.onPrimary,
                    )
                    Spacer(Modifier.height(0.dp))
                } else {
                    Text("配对并打开会话")
                }
            }
            if (onForget != null && !busy) {
                Spacer(Modifier.height(6.dp))
                TextButton(onClick = onForget, modifier = Modifier.fillMaxWidth()) {
                    Text("清除已保存的电脑地址")
                }
            }
            Spacer(Modifier.height(12.dp))
            Text(
                "配对后的设备可以查看全部会话并修改设置。此应用只在可信的家庭或私人局域网中使用；配对不加密网络流量。听写会在本机申请麦克风权限，音频经电脑端服务发送给所选的转写服务。",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun WebScreen(
    serverUrl: String,
    bridge: NativeAudioBridge,
    requestPermission: () -> Unit,
    onNeedsPairing: () -> Unit,
) {
    val context = LocalContext.current
    var webView by remember { mutableStateOf<WebView?>(null) }
    var canGoBack by remember { mutableStateOf(false) }
    var loadError by remember { mutableStateOf<String?>(null) }

    DisposableEffect(Unit) {
        onDispose { bridge.detach() }
    }
    BackHandler(enabled = canGoBack) { webView?.goBack() }

    Box(modifier = Modifier.fillMaxSize()) {
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { ctx ->
                val view = WebView(ctx)
                view.layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                view.setBackgroundColor(android.graphics.Color.WHITE)
                view.settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    databaseEnabled = true
                    allowFileAccess = false
                    allowContentAccess = false
                    mediaPlaybackRequiresUserGesture = false
                    mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                    userAgentString = "$userAgentString LearnHarnessAndroid/${BuildConfig.VERSION_NAME}"
                }
                CookieManager.getInstance().setAcceptCookie(true)
                bridge.attach(view) { requestPermission() }
                view.addJavascriptInterface(bridge, "LearnHarnessNative")
                view.webViewClient = object : WebViewClient() {
                    private var failed = false

                    override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                        val target = request?.url ?: return false
                        if (sameServer(target, serverUrl)) return false
                        if (target.scheme == "about" || target.scheme == "javascript") return false
                        openExternal(ctx, target)
                        return true
                    }

                    override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                        failed = false
                        val path = runCatching { Uri.parse(url).path }.getOrNull()?.trimEnd('/')
                        if (path == "/pair") {
                            onNeedsPairing()
                        }
                    }

                    override fun onPageFinished(view: WebView?, url: String?) {
                        canGoBack = view?.canGoBack() == true
                        if (!failed) loadError = null
                    }

                    override fun onReceivedError(view: WebView?, request: WebResourceRequest?, error: WebResourceError?) {
                        if (request?.isForMainFrame == true) {
                            failed = true
                            loadError = "无法连接电脑上的 LearnHarness。请确认电脑端正在运行，手机和电脑在同一个 Wi-Fi，并已允许 Windows 防火墙的本地子网访问。"
                        }
                    }

                    override fun onReceivedHttpError(view: WebView?, request: WebResourceRequest?, errorResponse: WebResourceResponse?) {
                        if (request?.isForMainFrame == true && (errorResponse?.statusCode ?: 0) >= 500) {
                            failed = true
                            loadError = "LearnHarness 服务暂时出错（HTTP ${errorResponse?.statusCode}）。请稍后重试。"
                        }
                    }
                }
                webView = view
                view.loadUrl(serverUrl)
                view
            },
            update = { view -> webView = view },
        )
        val failure = loadError
        if (failure != null) {
            Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                Column(
                    modifier = Modifier.safeDrawingPadding().padding(28.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.Start,
                ) {
                    Text("连不上电脑", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(10.dp))
                    Text(failure, style = MaterialTheme.typography.bodyMedium)
                    Spacer(Modifier.height(18.dp))
                    Button(onClick = { loadError = null; webView?.reload() }, modifier = Modifier.fillMaxWidth()) {
                        Text("重试")
                    }
                    Spacer(Modifier.height(8.dp))
                    OutlinedButton(onClick = onNeedsPairing, modifier = Modifier.fillMaxWidth()) {
                        Text("重新配对服务器")
                    }
                }
            }
        }
    }
}

private fun sameServer(target: Uri, base: String): Boolean {
    val root = Uri.parse(base)
    fun port(uri: Uri): Int = when {
        uri.port > 0 -> uri.port
        uri.scheme == "https" -> 443
        else -> 80
    }
    return target.scheme.equals(root.scheme, ignoreCase = true)
        && target.host.equals(root.host, ignoreCase = true)
        && port(target) == port(root)
}

private fun openExternal(context: Context, uri: Uri) {
    runCatching {
        context.startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
