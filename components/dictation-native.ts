"use client";

/** The Android shell captures PCM itself because a LAN HTTP page is not a
 * secure browser context: navigator.mediaDevices.getUserMedia is unavailable
 * there. This adapter keeps the native transport independent of any speech
 * provider — chunks feed the same DictationSession as the WebAudio worklet. */
export interface NativePcmBridge {
	startCapture(): void;
	stopCapture(): void;
	cancelCapture(): void;
}

export interface NativeDictationHandlers {
	onStarted?(): void;
	onChunk?(base64: string): void;
	onLevel?(rms: number): void;
	onError?(message?: string): void;
	onStopped?(): void;
}

export interface NativeCallbackHost {
	__lhNativeDictation?: NativeDictationHandlers;
}

export interface NativeCaptureCallbacks {
	onAudio(frame: Int16Array): void;
	onLevel(rms: number): void;
}

export interface NativeCapture {
	/** Resolves when AudioRecord is actually running; rejects on permission
	 * denial, microphone failure, or cancellation while pending. */
	start(): Promise<void>;
	/** Drains the native recorder, resolves once its final chunk arrived. */
	stop(timeoutMs?: number): Promise<void>;
	/** Resolves on a native completed stop, rejects on an error or timeout. */
	readonly stopped: Promise<void>;
	cancel(): void;
}

export class NativeCaptureError extends Error {
	constructor(readonly code: "permission_denied" | "microphone_unavailable" | "capture_failed" | "capture_incomplete" | "capture_cancelled", message?: string) {
		super(message ?? code);
		this.name = "NativeCaptureError";
	}
}

export function nativePcmBridge(scope: unknown = typeof window === "undefined" ? undefined : window): NativePcmBridge | undefined {
	const candidate = (scope as { LearnHarnessNative?: Partial<NativePcmBridge> } | undefined)?.LearnHarnessNative;
	if (!candidate || typeof candidate.startCapture !== "function" || typeof candidate.stopCapture !== "function" || typeof candidate.cancelCapture !== "function") return undefined;
	return candidate as NativePcmBridge;
}

export function decodePcmBase64(value: string): Int16Array {
	if (!value) return new Int16Array(0);
	const binary = atob(value);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	const samples = Math.floor(bytes.length / 2);
	const view = new DataView(bytes.buffer, bytes.byteOffset, samples * 2);
	const frame = new Int16Array(samples);
	for (let i = 0; i < samples; i++) frame[i] = view.getInt16(i * 2, true);
	return frame;
}

/** Normalized linear PCM RMS, matching the capture worklet's meter input. */
export function pcmRms(frame: Int16Array): number {
	if (!frame.length) return 0;
	let sum = 0;
	for (let i = 0; i < frame.length; i++) {
		const sample = (frame[i] ?? 0) / 32768;
		sum += sample * sample;
	}
	return Math.sqrt(sum / frame.length);
}

function captureError(message?: string): NativeCaptureError {
	if (message === "permission_denied") return new NativeCaptureError("permission_denied", "Microphone permission denied");
	if (message === "microphone_unavailable") return new NativeCaptureError("microphone_unavailable", "Microphone unavailable");
	return new NativeCaptureError("capture_failed", message || "Audio capture failed");
}

/** Install one native callback receiver. The Android shell only invokes the
 * current receiver, so a late message from a cancelled capture is harmless. */
export function createNativeCapture(bridge: NativePcmBridge, callbacks: NativeCaptureCallbacks, host: NativeCallbackHost): NativeCapture {
	let closed = false;
	let started = false;
	let startSettled = false;
	let stoppedSettled = false;
	let resolveStart!: () => void;
	let rejectStart!: (error: Error) => void;
	let resolveStopped!: () => void;
	let rejectStopped!: (error: Error) => void;
	const startPromise = new Promise<void>((resolve, reject) => { resolveStart = resolve; rejectStart = reject; });
	const stoppedPromise = new Promise<void>((resolve, reject) => { resolveStopped = resolve; rejectStopped = reject; });
	void startPromise.catch(() => {});
	void stoppedPromise.catch(() => {});
	const settleStart = (error?: Error) => {
		if (startSettled) return;
		startSettled = true;
		if (error) rejectStart(error); else resolveStart();
	};
	const settleStopped = (error?: Error) => {
		if (stoppedSettled) return;
		stoppedSettled = true;
		if (error) rejectStopped(error); else resolveStopped();
	};
	const cleanup = () => {
		if (host.__lhNativeDictation === handlers) delete host.__lhNativeDictation;
	};
	const fail = (error: NativeCaptureError, notifyNative: boolean) => {
		if (closed) return;
		closed = true;
		cleanup();
		if (!started) settleStart(error);
		settleStopped(error);
		if (notifyNative) {
			try { bridge.cancelCapture(); } catch { /* bridge already gone */ }
		}
	};
	const handlers: NativeDictationHandlers = {
		onStarted() {
			if (closed) return;
			started = true;
			settleStart();
		},
		onChunk(base64) {
			if (closed) return;
			try {
				const frame = decodePcmBase64(base64);
				if (!frame.length) return;
				callbacks.onAudio(frame);
				callbacks.onLevel(pcmRms(frame));
			} catch {
				fail(new NativeCaptureError("capture_failed", "Audio capture returned invalid PCM"), true);
			}
		},
		onLevel(rms) {
			if (closed || typeof rms !== "number" || !Number.isFinite(rms)) return;
			callbacks.onLevel(Math.max(0, Math.min(1, rms)));
		},
		onError(message) {
			fail(captureError(message), false);
		},
		onStopped() {
			if (closed) return;
			closed = true;
			started = true;
			settleStart();
			cleanup();
			settleStopped();
		},
	};
	return {
		start() {
			if (closed) return Promise.reject(new NativeCaptureError("capture_cancelled", "Audio capture canceled"));
			host.__lhNativeDictation = handlers;
			try { bridge.startCapture(); }
			catch { fail(new NativeCaptureError("capture_failed", "Could not start microphone capture"), false); }
			return startPromise;
		},
		stopped: stoppedPromise,
		stop(timeoutMs = 1500) {
			if (closed) return stoppedPromise;
			try { bridge.stopCapture(); }
			catch { fail(new NativeCaptureError("capture_failed", "Could not stop microphone capture"), false); return stoppedPromise; }
			if (timeoutMs <= 0) return stoppedPromise;
			return new Promise<void>((resolve, reject) => {
				const timer = setTimeout(() => {
					const error = new NativeCaptureError("capture_incomplete", "Audio capture did not finish");
					fail(error, true);
					reject(error);
				}, timeoutMs);
				stoppedPromise.then(() => { clearTimeout(timer); resolve(); }, (error: Error) => { clearTimeout(timer); reject(error); });
			});
		},
		cancel() {
			if (closed) return;
			const error = new NativeCaptureError("capture_cancelled", "Audio capture canceled");
			closed = true;
			cleanup();
			settleStart(error);
			settleStopped(error);
			try { bridge.cancelCapture(); } catch { /* bridge already gone */ }
		},
	};
}

declare global {
	interface Window {
		LearnHarnessNative?: NativePcmBridge;
		__lhNativeDictation?: NativeDictationHandlers;
	}
}
