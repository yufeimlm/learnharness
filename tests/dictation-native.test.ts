import assert from "node:assert/strict";
import { test } from "node:test";
import {
	createNativeCapture, decodePcmBase64, NativeCaptureError, nativePcmBridge, pcmRms,
	type NativeCallbackHost, type NativePcmBridge,
} from "../components/dictation-native.ts";

function frameBase64(samples: number[]): string {
	const frame = new Int16Array(samples);
	return Buffer.from(frame.buffer, frame.byteOffset, frame.byteLength).toString("base64");
}

function fakeBridge() {
	const calls = { start: 0, stop: 0, cancel: 0 };
	const bridge: NativePcmBridge = {
		startCapture() { calls.start++; },
		stopCapture() { calls.stop++; },
		cancelCapture() { calls.cancel++; },
	};
	const host: NativeCallbackHost = {};
	return {
		bridge, host, calls,
		emitStarted() { host.__lhNativeDictation?.onStarted?.(); },
		emitChunk(samples: number[]) { host.__lhNativeDictation?.onChunk?.(frameBase64(samples)); },
		emitError(code: string) { host.__lhNativeDictation?.onError?.(code); },
		emitStopped() { host.__lhNativeDictation?.onStopped?.(); },
	};
}

test("native PCM base64 decodes little-endian signed 16-bit samples and computes normalized RMS", () => {
	assert.deepEqual([...decodePcmBase64(frameBase64([1, -2, 300, -32768, 32767]))], [1, -2, 300, -32768, 32767]);
	assert.deepEqual([...decodePcmBase64("")], []);
	assert.deepEqual([...decodePcmBase64("AQ==")], [], "a partial sample is ignored");
	assert.equal(pcmRms(new Int16Array([0, 0])), 0);
	assert.ok(Math.abs(pcmRms(new Int16Array([16384, -16384])) - 0.5) < 1e-6);
	assert.equal(nativePcmBridge({ LearnHarnessNative: { startCapture() {} } }), undefined);
});

test("bridge discovery requires all three capture methods", () => {
	const { bridge } = fakeBridge();
	assert.equal(nativePcmBridge({ LearnHarnessNative: bridge }), bridge);
});

test("native capture delivers chunks and resolves stop only after the drained tail", async () => {
	const f = fakeBridge();
	const audio: number[][] = [];
	const levels: number[] = [];
	const capture = createNativeCapture(f.bridge, { onAudio: frame => audio.push([...frame]), onLevel: level => levels.push(level) }, f.host);
	const started = capture.start();
	assert.equal(f.calls.start, 1);
	assert.ok(f.host.__lhNativeDictation, "callbacks are installed before AudioRecord starts");
	let stopped = false;
	const stopping = capture.stop(1000).then(() => { stopped = true; });
	assert.equal(f.calls.stop, 1);
	assert.equal(stopped, false, "the final chunk may still be in flight");
	f.emitStarted();
	await started;
	f.emitChunk([1, -2, 3]);
	f.emitChunk([9]);
	assert.deepEqual(audio, [[1, -2, 3], [9]]);
	assert.equal(levels.length, 2);
	assert.ok(levels[0]! > 0 && levels[0]! < 1);
	await Promise.resolve();
	assert.equal(stopped, false);
	f.emitStopped();
	await stopping;
	await capture.stopped;
	assert.equal(stopped, true);
	assert.equal(f.host.__lhNativeDictation, undefined, "the bridge releases its callback receiver");
});

test("permission denial rejects before recording and returns a typed error", async () => {
	const f = fakeBridge();
	const capture = createNativeCapture(f.bridge, { onAudio() {}, onLevel() {} }, f.host);
	const started = capture.start();
	f.emitError("permission_denied");
	await assert.rejects(started, (error: unknown) => error instanceof NativeCaptureError && error.code === "permission_denied");
	await assert.rejects(capture.stopped, (error: unknown) => error instanceof NativeCaptureError && error.code === "permission_denied");
	assert.equal(f.host.__lhNativeDictation, undefined);
});

test("runtime microphone failure rejects the stopped promise and cleanup calls cancel", async () => {
	const f = fakeBridge();
	const capture = createNativeCapture(f.bridge, { onAudio() {}, onLevel() {} }, f.host);
	const started = capture.start();
	f.emitStarted();
	await started;
	const failure = capture.stopped.catch(error => error);
	f.emitError("microphone_unavailable");
	assert.ok(await failure instanceof NativeCaptureError);
	capture.cancel();
	assert.equal(f.calls.cancel, 0, "dispose is idempotent after a terminal error");
});

test("a stop that never drains times out, cancels the native recorder, and keeps the received chunks", async () => {
	const f = fakeBridge();
	const audio: number[][] = [];
	const capture = createNativeCapture(f.bridge, { onAudio: frame => audio.push([...frame]), onLevel() {} }, f.host);
	const started = capture.start();
	f.emitStarted();
	await started;
	f.emitChunk([7, 8]);
	await assert.rejects(capture.stop(5), /did not finish/);
	assert.deepEqual(audio, [[7, 8]]);
	assert.equal(f.calls.cancel, 1);
	assert.equal(f.host.__lhNativeDictation, undefined);
});

test("cancelling a pending start settles both promises and removes callbacks", async () => {
	const f = fakeBridge();
	const capture = createNativeCapture(f.bridge, { onAudio() {}, onLevel() {} }, f.host);
	const started = capture.start();
	const stopped = capture.stopped.catch(error => error);
	capture.cancel();
	await assert.rejects(started, (error: unknown) => error instanceof NativeCaptureError && error.code === "capture_cancelled");
	assert.ok(await stopped instanceof NativeCaptureError);
	assert.equal(f.calls.cancel, 1);
	assert.equal(f.host.__lhNativeDictation, undefined);
});
