package com.yufeimlm.learnharness

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.util.concurrent.Executors

/** Captures 16 kHz mono signed PCM directly from AudioRecord. A LAN HTTP page
 * is not a browser secure context, so getUserMedia is unavailable there; the
 * captured chunks feed the existing web dictation state machine instead. */
class NativeAudioBridge(private val context: Context) {
    private val main = Handler(Looper.getMainLooper())
    private val control = Executors.newSingleThreadExecutor()

    @Volatile private var webView: WebView? = null
    @Volatile private var permissionRequester: (() -> Unit)? = null
    @Volatile private var pendingStart = false
    @Volatile private var recording = false
    @Volatile private var generation = 0
    private var record: AudioRecord? = null
    private var reader: Thread? = null

    fun attach(view: WebView, requestPermission: () -> Unit) {
        webView = view
        permissionRequester = requestPermission
    }

    fun detach() {
        main.post {
            generation++
            pendingStart = false
            recording = false
            control.execute { stopAndRelease() }
            webView = null
            permissionRequester = null
        }
    }

    @JavascriptInterface
    fun startCapture() {
        main.post {
            if (pendingStart || recording) {
                emitError("capture_failed")
                return@post
            }
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                beginCapture()
            } else {
                pendingStart = true
                val requester = permissionRequester
                if (requester == null) {
                    pendingStart = false
                    emitError("permission_denied")
                } else {
                    requester.invoke()
                }
            }
        }
    }

    /** Called on the main thread by the ActivityResult callback. */
    fun onPermissionResult(granted: Boolean) {
        main.post {
            if (!pendingStart) return@post
            pendingStart = false
            if (granted) beginCapture() else emitError("permission_denied")
        }
    }

    @JavascriptInterface
    fun stopCapture() {
        main.post {
            generation++
            pendingStart = false
            recording = false
            control.execute {
                stopAndRelease()
                emitCall("onStopped()")
            }
        }
    }

    @JavascriptInterface
    fun cancelCapture() {
        main.post {
            generation++
            pendingStart = false
            recording = false
            control.execute { stopAndRelease() }
        }
    }

    /** The WebView went to the background: end the capture and tell the page
     * so the unsent draft is not left in a permanently "recording" state. */
    fun interruptForBackground() {
        main.post {
            val active = pendingStart || recording || record != null
            if (!active) return@post
            generation++
            pendingStart = false
            recording = false
            control.execute {
                stopAndRelease()
                emitError("microphone_unavailable")
            }
        }
    }

    private fun beginCapture() {
        val ticket = ++generation
        control.execute {
            if (ticket != generation) return@execute
            val minBuffer = AudioRecord.getMinBufferSize(
                SAMPLE_RATE,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,
            )
            if (minBuffer <= 0) {
                emitError("microphone_unavailable")
                return@execute
            }
            val bufferSize = maxOf(minBuffer, CHUNK_BYTES * 2)
            val recorder = try {
                AudioRecord(
                    MediaRecorder.AudioSource.VOICE_RECOGNITION,
                    SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    bufferSize,
                )
            } catch (_: Exception) {
                null
            }
            if (recorder == null || recorder.state != AudioRecord.STATE_INITIALIZED) {
                runCatching { recorder?.release() }
                emitError("microphone_unavailable")
                return@execute
            }
            if (ticket != generation) {
                runCatching { recorder.release() }
                return@execute
            }
            try {
                recorder.startRecording()
            } catch (_: Exception) {
                runCatching { recorder.release() }
                emitError("microphone_unavailable")
                return@execute
            }
            record = recorder
            recording = true
            emitCall("onStarted()")
            val thread = Thread({ readLoop(recorder, ticket) }, "LearnHarnessAudioRecord")
            reader = thread
            thread.start()
        }
    }

    @SuppressLint("MissingPermission")
    private fun readLoop(recorder: AudioRecord, ticket: Int) {
        val buffer = ByteArray(CHUNK_BYTES)
        try {
            while (recording && ticket == generation) {
                val read = recorder.read(buffer, 0, buffer.size)
                if (read <= 0) {
                    if (read < 0 && recording && ticket == generation) emitError("microphone_unavailable")
                    break
                }
                val even = read and 1.inv()
                if (even <= 0 || ticket != generation) continue
                val encoded = Base64.encodeToString(buffer, 0, even, Base64.NO_WRAP)
                emitCall("onChunk(${JSONObject.quote(encoded)})")
            }
        } catch (_: Exception) {
            if (recording && ticket == generation) emitError("microphone_unavailable")
        }
    }

    private fun stopAndRelease() {
        recording = false
        val recorder = record
        record = null
        val thread = reader
        reader = null
        runCatching { recorder?.stop() }
        if (thread != null && thread !== Thread.currentThread()) {
            runCatching { thread.join(1200) }
        }
        runCatching { recorder?.release() }
    }

    private fun emitCall(script: String) {
        emitJs("window.__lhNativeDictation && window.__lhNativeDictation.$script")
    }

    private fun emitError(code: String) {
        emitCall("onError(${JSONObject.quote(code)})")
    }

    private fun emitJs(script: String) {
        val view = webView ?: return
        val run = Runnable { view.evaluateJavascript(script, null) }
        if (Looper.myLooper() == Looper.getMainLooper()) run.run() else main.post(run)
    }

    companion object {
        private const val SAMPLE_RATE = 16000
        // 0.5 seconds of 16-bit mono PCM: two bytes per sample.
        private const val CHUNK_BYTES = SAMPLE_RATE / 2 * 2
    }
}
