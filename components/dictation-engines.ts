"use client";

import { deepgramListenUrl, dictationMaxPcmBytes, DICTATION_ENGINES } from "@/src/core";
import { createTranslator, type Translate } from "@/lib/i18n";
import type { DictationRunConfig } from "./dictation-preference";

export const DICTATION_KEYLESS = "Dictation needs a Deepgram key";
export const WARM_TOKEN_TTL_MS = 3 * 60_000;
const english: Translate = createTranslator("en");
export type WarmMinter = { mint: (t?: Translate) => Promise<string>; refresh: (t?: Translate) => void };

export function createWarmMinter(mint: (t?: Translate) => Promise<string>, now: () => number = Date.now, ttlMs = WARM_TOKEN_TTL_MS): WarmMinter {
	let warm: { p: Promise<string>; at: number } | null = null;
	const m: WarmMinter = {
		mint: (t: Translate = english) => {
			if (!warm || now() - warm.at > ttlMs) {
				const p = mint(t).catch((error: unknown) => {
					if (warm?.p === p) warm = null;
					throw error;
				});
				warm = { p, at: now() };
			}
			return warm.p;
		},
		refresh: (t: Translate = english) => { warm = null; m.mint(t).catch(() => {}); },
	};
	return m;
}

export class DictationSetupError extends Error {
	constructor(message: string, readonly row: string) { super(message); }
}

async function mintFreshToken(t: Translate = english): Promise<string> {
	const res = await fetch("/api/stt/token");
	const data = await res.json() as { token?: string; message?: string };
	if (!res.ok || !data.token) {
		if (res.status === 503) throw new DictationSetupError(t("chat.dictation.needsDeepgramKey"), "DEEPGRAM_API_KEY");
		throw new Error(data.message ?? t("chat.dictation.tokenRouteFailed", { status: res.status }));
	}
	return data.token;
}
const warmTokens = createWarmMinter(mintFreshToken);
export const warmDeepgram = (t: Translate = english) => warmTokens.refresh(t);

/** One transport for one immutable recording. Only the recorder delivers text.
 * A transport that ends itself settles the same promise as an explicit Stop. */
export interface DictationSession {
	connect(): void;
	push(frame: Int16Array): void;
	finish(): void;
	cancel(): void;
	result: Promise<string>;
}
interface SessionEvents { ready(): void; limit(): void }

/** A terminal streaming failure can still carry finalized speech. Unlike
 * cancel, transport failure must deliver these words before rejecting Finish. */
export class DictationTransportError extends Error {
	constructor(readonly transcript: string, cause: unknown) {
		super(cause instanceof Error ? cause.message : english("chat.dictation.deepgramConnectionLost"), { cause });
	}
}

function completion() {
	let resolve!: (text: string) => void;
	let reject!: (error: unknown) => void;
	const result = new Promise<string>((yes, no) => { resolve = yes; reject = no; });
	return { result, resolve, reject };
}

/** Deepgram wire protocol, token cache, reconnect and completion live here.
 * Socket opens only after the mic graph is live; startup speech is queued. */
function deepgramSession(config: DictationRunConfig, token: Promise<string>, events: SessionEvents, t: Translate): DictationSession {
	const done = completion();
	let socket: WebSocket | null = null;
	let pending: Int16Array[] = [];
	const finals: string[] = [];
	let ended = false;
	let stopping = false;
	let reconnects = 0;
	let safety: ReturnType<typeof setTimeout> | undefined;
	function close() {
		clearTimeout(safety);
		const ws = socket;
		socket = null;
		pending = [];
		try { ws?.close(); } catch {}
	}
	function settle(error?: unknown) {
		if (ended) return;
		ended = true;
		close();
		const text = finals.join(" ");
		if (error) done.reject(text ? new DictationTransportError(text, error) : error);
		else done.resolve(text);
	}
	function closeStream() {
		if (!socket || socket.readyState !== WebSocket.OPEN) return;
		try { socket.send(JSON.stringify({ type: "CloseStream" })); }
		catch { settle(new Error(t("chat.dictation.deepgramConnectionLost"))); return; }
		clearTimeout(safety);
		safety = setTimeout(() => settle(), 3000);
	}
	function open(jwt: string) {
		if (ended) return;
		let ws: WebSocket;
		try { ws = new WebSocket(deepgramListenUrl(config.language), ["bearer", jwt]); }
		catch { settle(new Error(t("chat.dictation.deepgramConnectFailed"))); return; }
		socket = ws;
		const live = () => !ended && socket === ws;
		ws.addEventListener("open", () => {
			if (!live()) return;
			try { for (const frame of pending) ws.send(frame); }
			catch { settle(new Error(t("chat.dictation.deepgramConnectionLost"))); return; }
			pending = [];
			if (stopping) closeStream(); else events.ready();
		});
		ws.addEventListener("message", event => {
			if (!live()) return;
			try {
				const msg = JSON.parse(event.data as string);
				const text: unknown = msg.channel?.alternatives?.[0]?.transcript;
				if (msg.type === "Results" && msg.is_final && typeof text === "string" && text) finals.push(text);
			} catch { /* ignore non-transcript events */ }
		});
		ws.addEventListener("close", event => {
			if (!live()) return;
			if (event.code === 1000) { settle(); return; }
			socket = null;
			if (!stopping && reconnects++ < 1) {
				mintFreshToken(t).then(open).catch(() => settle(new Error(t("chat.dictation.deepgramReconnectFailed"))));
			} else settle(new Error(t("chat.dictation.deepgramConnectionLostCode", { code: event.code })));
		});
	}
	return {
		result: done.result,
		connect: () => { void token.then(open, settle); },
		push(frame) {
			if (ended || stopping) return;
			if (socket?.readyState === WebSocket.OPEN) {
				try { socket.send(frame); } catch { settle(new Error(t("chat.dictation.deepgramConnectionLost"))); }
			} else { pending.push(frame); if (pending.length > 256) pending.shift(); }
		},
		finish() {
			if (ended || stopping) return;
			stopping = true;
			if (socket?.readyState === WebSocket.OPEN) closeStream();
			else if (!pending.length) settle();
			else safety = setTimeout(() => settle(new Error(t("chat.dictation.deepgramTimedOut"))), 10_000);
		},
		cancel() { if (!ended) { ended = true; close(); done.resolve(""); } },
	};
}

function batchSession(config: DictationRunConfig, events: SessionEvents, t: Translate): DictationSession {
	const done = completion();
	const controller = new AbortController();
	let frames: Int16Array[] = [];
	let bytes = 0;
	let finishing = false;
	const label = DICTATION_ENGINES.find(engine => engine.id === config.engine)!.label;
	const maxBytes = dictationMaxPcmBytes(config.engine);
	return {
		result: done.result,
		connect: events.ready,
		push(frame) {
			if (finishing || controller.signal.aborted) return;
			const remaining = maxBytes - bytes;
			if (frame.byteLength > remaining) frame = frame.slice(0, remaining / 2);
			if (frame.length) { frames.push(frame); bytes += frame.byteLength; }
			if (bytes >= maxBytes) events.limit();
		},
		finish() {
			if (finishing || controller.signal.aborted) return;
			finishing = true;
			const pcm = new Uint8Array(bytes);
			let offset = 0;
			for (const frame of frames) {
				pcm.set(new Uint8Array(frame.buffer, frame.byteOffset, frame.byteLength), offset);
				offset += frame.byteLength;
			}
			frames = [];
			if (!pcm.length) { done.resolve(""); return; }
			void (async () => {
				try {
					const response = await fetch(`/api/stt/transcribe/${config.engine}`, {
						method: "POST", headers: { "Content-Type": "application/octet-stream", "x-dictation-config": encodeURIComponent(JSON.stringify(config)) },
						body: pcm, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(300_000)]),
					});
					const body = await response.json() as { text?: unknown; message?: unknown };
					if (!response.ok || typeof body.text !== "string") throw new Error(typeof body.message === "string" ? body.message : t("chat.dictation.transcriptionFailed", { label }));
					done.resolve(body.text);
				} catch (error) { done.reject(error); }
			})();
		},
		cancel() { frames = []; controller.abort(); done.resolve(""); },
	};
}

/** Refuse missing setup before opening the mic. No other engine is tried. */
export async function startDictationSession(config: DictationRunConfig, events: SessionEvents, signal: AbortSignal, t: Translate = english): Promise<DictationSession> {
	if (config.engine === "deepgram") {
		// Mint concurrently with mic initialization; the socket remains mic-gated.
		const token = warmTokens.mint(t);
		void token.catch(() => {});
		return deepgramSession(config, token, events, t);
	}
	if (config.engine === "parakeet") {
		const response = await fetch("/api/stt/local", { signal });
		const status = await response.json() as { model?: { state?: string } };
		if (!response.ok || status.model?.state !== "ready") throw new DictationSetupError(t("chat.dictation.downloadParakeet"), "dictation");
	} else if (config.engine === "custom") {
		if (!config.customBaseUrl || !config.customModel) throw new DictationSetupError(t("chat.dictation.setupServer"), "dictation");
	} else {
		const keyId = config.engine === "openai" ? "OPENAI_API_KEY"
			: config.engine === "groq" ? "GROQ_API_KEY" : "DEEPSEEK_API_KEY";
		const response = await fetch("/api/keys", { signal });
		const body = await response.json() as { keys?: { id: string; present: boolean }[] };
		if (!response.ok || !Array.isArray(body.keys)) throw new Error(t("chat.dictation.checkCredentials"));
		if (!body.keys.some(key => key.id === keyId && key.present)) {
			const key = config.engine === "openai" ? "chat.dictation.needsOpenAIKey" as const
				: config.engine === "groq" ? "chat.dictation.needsGroqKey" as const : "chat.dictation.needsDeepSeekKey" as const;
			const row = config.engine === "deepseek" ? "DEEPSEEK_API_KEY" : "dictation";
			throw new DictationSetupError(t(key), row);
		}
	}
	return batchSession(config, events, t);
}
