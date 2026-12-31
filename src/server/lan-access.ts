import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { lanModeEnabled, lanSessionAuthorized } from "./desktop-access.ts";

export const LAN_PAIRING_TTL_MS = 10 * 60_000;
export const LAN_PAIRING_LOCK_MS = 60_000;
export const LAN_PAIRING_MAX_FAILURES = 5;

export interface LanPairingRecord {
	code: string;
	issuedAt: number;
	expiresAt: number;
	failedAttempts: number;
	lockedUntil: number;
}

export interface LanStatus {
	enabled: boolean;
	port: number;
	localUrl: string;
	urls: string[];
	pairing: { code: string; expiresAt: number };
}

function pairingFile(env: Record<string, string | undefined>): string {
	if (env.LH_LAN_PAIRING_FILE) return path.resolve(env.LH_LAN_PAIRING_FILE);
	const data = env.LH_DATA_DIR ? path.resolve(env.LH_DATA_DIR) : path.join(process.cwd(), "data");
	return path.join(data, "lan-pairing.json");
}

function validCode(value: unknown): value is string {
	return typeof value === "string" && /^\d{8}$/.test(value);
}

function validRecord(value: unknown): value is LanPairingRecord {
	if (!value || typeof value !== "object" || Array.isArray(value)) return false;
	const record = value as Record<string, unknown>;
	return validCode(record.code)
		&& typeof record.issuedAt === "number" && Number.isFinite(record.issuedAt)
		&& typeof record.expiresAt === "number" && Number.isFinite(record.expiresAt)
		&& typeof record.failedAttempts === "number" && Number.isInteger(record.failedAttempts) && record.failedAttempts >= 0
		&& typeof record.lockedUntil === "number" && Number.isFinite(record.lockedUntil);
}

function newRecord(now: number, code = String(randomInt(0, 100_000_000)).padStart(8, "0")): LanPairingRecord {
	return { code, issuedAt: now, expiresAt: now + LAN_PAIRING_TTL_MS, failedAttempts: 0, lockedUntil: 0 };
}

function writeRecord(env: Record<string, string | undefined>, record: LanPairingRecord): void {
	const file = pairingFile(env);
	fs.mkdirSync(path.dirname(file), { recursive: true });
	const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
	fs.writeFileSync(/* turbopackIgnore: true */ temporary, JSON.stringify(record, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
	fs.renameSync(/* turbopackIgnore: true */ temporary, /* turbopackIgnore: true */ file);
}

function readRecord(env: Record<string, string | undefined>): LanPairingRecord | null {
	try {
		const raw: unknown = JSON.parse(fs.readFileSync(/* turbopackIgnore: true */ pairingFile(env), "utf8"));
		return validRecord(raw) ? raw : null;
	} catch {
		return null;
	}
}

/** Return a live code, persisting a fresh one only when absent/expired.
 * The deployment launcher reads the same file for the local auto-pair URL. */
export function getLanPairing(env: Record<string, string | undefined> = process.env, now = Date.now()): LanPairingRecord {
	const existing = readRecord(env);
	if (existing && existing.expiresAt > now) return existing;
	const fresh = newRecord(now);
	writeRecord(env, fresh);
	return fresh;
}

export function ensureLanPairingFile(env: Record<string, string | undefined> = process.env): void {
	if (lanModeEnabled(env)) getLanPairing(env);
}

export function rotateLanPairingCode(env: Record<string, string | undefined> = process.env, now = Date.now()): LanPairingRecord {
	const fresh = newRecord(now);
	writeRecord(env, fresh);
	return fresh;
}

export type PairingVerdict = { ok: true } | { ok: false; reason: "invalid" | "expired" | "locked"; retryAfterSeconds?: number };

function codeMatches(supplied: string, expected: string): boolean {
	const a = createHash("sha256").update(supplied).digest();
	const b = createHash("sha256").update(expected).digest();
	return timingSafeEqual(a, b);
}

/** One global attempt counter protects the eight-digit code without needing
 * a trusted client address (the pairing API deliberately has no session). */
export function verifyLanPairingCode(input: unknown, env: Record<string, string | undefined> = process.env, now = Date.now()): PairingVerdict {
	const supplied = typeof input === "string" ? input.replace(/\s+/g, "") : "";
	let current = getLanPairing(env, now);
	if (current.expiresAt <= now) return { ok: false, reason: "expired" };
	if (current.lockedUntil > now) {
		return { ok: false, reason: "locked", retryAfterSeconds: Math.max(1, Math.ceil((current.lockedUntil - now) / 1000)) };
	}
	if (validCode(supplied) && codeMatches(supplied, current.code)) {
		if (current.failedAttempts !== 0 || current.lockedUntil !== 0) {
			current = { ...current, failedAttempts: 0, lockedUntil: 0 };
			writeRecord(env, current);
		}
		return { ok: true };
	}
	const failedAttempts = current.failedAttempts + 1;
	const locked = failedAttempts >= LAN_PAIRING_MAX_FAILURES;
	current = {
		...current,
		failedAttempts: locked ? 0 : failedAttempts,
		lockedUntil: locked ? now + LAN_PAIRING_LOCK_MS : current.lockedUntil,
	};
	writeRecord(env, current);
	if (locked) return { ok: false, reason: "locked", retryAfterSeconds: Math.ceil(LAN_PAIRING_LOCK_MS / 1000) };
	return { ok: false, reason: "invalid" };
}

function lanPort(env: Record<string, string | undefined>): number {
	const parsed = Number(env.LH_LAN_PORT ?? "3000");
	return Number.isInteger(parsed) && parsed > 0 && parsed <= 65535 ? parsed : 3000;
}

export function lanUrls(env: Record<string, string | undefined> = process.env): string[] {
	const port = lanPort(env);
	const urls: string[] = [];
	for (const addresses of Object.values(os.networkInterfaces())) {
		for (const address of addresses ?? []) {
			if (address.family !== "IPv4" || address.internal) continue;
			if (address.address.startsWith("169.254.")) continue;
			urls.push(`http://${address.address}:${port}`);
		}
	}
	return [...new Set(urls)];
}

export function lanStatus(env: Record<string, string | undefined> = process.env, now = Date.now()): LanStatus {
	const port = lanPort(env);
	const pairing = getLanPairing(env, now);
	return {
		enabled: lanModeEnabled(env),
		port,
		localUrl: `http://localhost:${port}`,
		urls: lanUrls(env),
		pairing: { code: pairing.code, expiresAt: pairing.expiresAt },
	};
}

/** Paths that must be reachable before a device holds a session cookie. */
export function isLanPublicPath(pathname: string): boolean {
	return pathname === "/pair"
		|| pathname === "/api/lan/health"
		|| pathname === "/api/lan/pair"
		|| pathname.startsWith("/_next/static/")
		|| pathname === "/favicon.ico";
}

export { lanModeEnabled, lanSessionAuthorized };
