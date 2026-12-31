import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { NextRequest } from "next/server";
import { proxy } from "../proxy.ts";
import {
	LAN_PAIRING_LOCK_MS, LAN_PAIRING_MAX_FAILURES, LAN_PAIRING_TTL_MS, getLanPairing, lanStatus,
	rotateLanPairingCode, verifyLanPairingCode, type LanPairingRecord,
} from "../src/server/lan-access.ts";
import {
	LAN_SESSION_COOKIE, apiRequestRefusal, lanCookieHeader, lanCookieToken, lanModeEnabled,
	lanSessionAuthorized, pairingRequestRefusal, rotateLanSecret,
} from "../src/server/desktop-access.ts";
import { lanPairingPageHtml } from "../src/server/lan-pair-page.ts";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lh-lan-access-"));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

function envFor(name: string, extra: Record<string, string | undefined> = {}) {
	const dir = path.join(tmp, name);
	fs.mkdirSync(dir, { recursive: true });
	return {
		LH_LAN_MODE: "1",
		LH_DATA_DIR: dir,
		LH_LAN_PAIRING_FILE: path.join(dir, "lan-pairing.json"),
		LH_LAN_SECRET_FILE: path.join(dir, "lan-secret"),
		LH_LAN_SECRET: "a".repeat(64),
		LH_LAN_PORT: "3000",
		LH_AUTH_FILE: path.join(dir, "auth.json"),
		...extra,
	} as Record<string, string | undefined>;
}

async function withEnv<T>(values: Record<string, string | undefined>, run: () => Promise<T> | T): Promise<T> {
	const saved = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
	for (const [key, value] of Object.entries(values)) {
		if (value === undefined) delete process.env[key]; else process.env[key] = value;
	}
	try { return await run(); }
	finally {
		for (const [key, value] of Object.entries(saved)) {
			if (value === undefined) delete process.env[key]; else process.env[key] = value;
		}
	}
}

function request(url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) {
	return new NextRequest(url, init);
}

test("LAN mode is opt-in and device cookies are signed, stable across calls, and host/header driven", () => {
	const env = envFor("cookie");
	assert.equal(lanModeEnabled(env), true);
	assert.equal(lanModeEnabled({}), false);
	assert.equal(lanSessionAuthorized(new Headers(), env), false);
	const token = lanCookieToken(env);
	assert.equal(token, lanCookieToken(env));
	assert.equal(lanSessionAuthorized(new Headers({ cookie: `${LAN_SESSION_COOKIE}=${token}` }), env), true);
	assert.equal(lanSessionAuthorized(new Headers({ cookie: `${LAN_SESSION_COOKIE}=${token}x` }), env), false);
	assert.equal(lanSessionAuthorized(new Headers({ cookie: `other=x; ${LAN_SESSION_COOKIE}=${token}` }), env), true);
	const header = lanCookieHeader(env);
	assert.match(header, /HttpOnly/);
	assert.match(header, /SameSite=Strict/);
	assert.match(header, /Max-Age=15552000/);
	const noEnvSecret = { ...env };
	delete noEnvSecret.LH_LAN_SECRET;
	lanCookieToken(noEnvSecret);
	assert.ok(fs.existsSync(env.LH_LAN_SECRET_FILE!), "the signing key is persisted in its config file");
	const rotated = rotateLanSecret(env);
	assert.notEqual(rotated, "a".repeat(64));
	assert.equal(lanSessionAuthorized(new Headers({ cookie: `${LAN_SESSION_COOKIE}=${token}` }), env), false);
	assert.equal(lanSessionAuthorized(new Headers({ cookie: `${LAN_SESSION_COOKIE}=${lanCookieToken(env)}` }), env), true);
});

test("pairing codes are eight digits, expire, rotate, and lock after repeated failures", () => {
	const env = envFor("pairing");
	const now = 1_800_000_000_000;
	const first = getLanPairing(env, now);
	assert.match(first.code, /^\d{8}$/);
	assert.equal(first.expiresAt, now + LAN_PAIRING_TTL_MS);
	assert.equal(getLanPairing(env, now + 1).code, first.code, "a live code is stable across calls");
	assert.deepEqual(verifyLanPairingCode(first.code, env, now + 2), { ok: true });
	for (let i = 0; i < LAN_PAIRING_MAX_FAILURES - 1; i++) {
		assert.deepEqual(verifyLanPairingCode("00000000" === first.code ? "11111111" : "00000000", env, now + 3 + i), { ok: false, reason: "invalid" });
	}
	const locked = verifyLanPairingCode("99999999", env, now + 9);
	assert.equal(locked.ok, false);
	assert.equal(locked.reason, "locked");
	assert.ok(locked.retryAfterSeconds && locked.retryAfterSeconds > 0);
	assert.equal(verifyLanPairingCode(first.code, env, now + 10).ok, false, "the correct code is also blocked while locked");
	assert.equal(verifyLanPairingCode(first.code, env, now + LAN_PAIRING_LOCK_MS + 11).ok, true, "lock expires");
	const second = rotateLanPairingCode(env, now + 20);
	assert.match(second.code, /^\d{8}$/);
	assert.notEqual(second.code, first.code);
	assert.equal(verifyLanPairingCode(first.code, env, now + 21).ok, false, "rotation retires the old code");
	const third = getLanPairing(env, now + 20 + LAN_PAIRING_TTL_MS + 1);
	assert.notEqual(third.code, second.code, "an expired code is replaced");
	assert.equal(verifyLanPairingCode(second.code, env, now + 20 + LAN_PAIRING_TTL_MS + 2).ok, false);
});

test("status reports the local/LAN URLs and current pairing data", () => {
	const env = envFor("status", { LH_LAN_PORT: "3100" });
	const status = lanStatus(env, 1000);
	assert.equal(status.enabled, true);
	assert.equal(status.localUrl, "http://localhost:3100");
	assert.ok(status.urls.every(url => /^http:\/\/\d+\.\d+\.\d+\.\d+:3100$/.test(url)));
	assert.match(status.pairing.code, /^\d{8}$/);
});

test("pairing exchange and Host/Origin checks are separated from the authenticated API guard", () => {
	const env = envFor("guard");
	const makePair = (headers: Record<string, string> = { origin: "http://192.168.1.10:3000" }) => new Request("http://192.168.1.10:3000/api/lan/pair", {
		method: "POST", headers: { "content-type": "application/json", ...headers }, body: "{}",
	});
	const pair = makePair();
	assert.equal(pairingRequestRefusal(pair, env), undefined);
	assert.match(pairingRequestRefusal(makePair({ origin: "http://evil.example" }), env) ?? "", /Cross-site/);
	assert.match(pairingRequestRefusal(makePair({ host: "rebind.attacker.example", origin: "http://rebind.attacker.example" }), env) ?? "", /host name/);
	assert.match(pairingRequestRefusal(makePair(), {}) ?? "", /disabled/);
	assert.match(apiRequestRefusal(new Request("http://192.168.1.10:3000/api/chats"), env) ?? "", /Pair this device/);
	const token = lanCookieToken(env);
	assert.equal(apiRequestRefusal(new Request("http://192.168.1.10:3000/api/chats", { headers: { cookie: `${LAN_SESSION_COOKIE}=${token}` } }), env), undefined);
	// A route that bypasses the proxy still refuses an unpaired LAN caller.
	assert.match(apiRequestRefusal(new Request("http://192.168.1.10:3000/api/plugins/x/documents/markdown", { method: "POST", headers: { cookie: "" } }), env) ?? "", /Pair this device/);
});

test("proxy protects pages and APIs, serves a standalone pairing page, and preserves public health/assets", async () => {
	const env = envFor("proxy");
	await withEnv(env, async () => {
		const { ensureLanPairingFile } = await import("../src/server/lan-access.ts");
		ensureLanPairingFile();
		const root = proxy(request("http://192.168.1.10:3000/"));
		assert.equal(root.status, 307);
		assert.equal(root.headers.get("location"), "http://192.168.1.10:3000/pair");
		const api = proxy(request("http://192.168.1.10:3000/api/chats"));
		assert.equal(api.status, 401);
		assert.match(await api.text(), /Pair this device/);
		const pair = proxy(request("http://192.168.1.10:3000/pair", { headers: { "accept-language": "zh-CN" } }));
		assert.equal(pair.status, 200);
		assert.match(pair.headers.get("content-type") ?? "", /text\/html/);
		assert.match(pair.headers.get("content-security-policy") ?? "", /default-src 'none'/);
		const html = await pair.text();
		assert.match(html, /配对这台设备/);
		assert.match(html, /id="pair-form"/);
		assert.doesNotMatch(html, /\/api\/events|_next\/static/, "the pairing page never boots the app shell");
		assert.equal(proxy(request("http://192.168.1.10:3000/api/lan/health")).headers.get("x-middleware-next"), "1");
		assert.equal(proxy(request("http://192.168.1.10:3000/api/lan/pair", { method: "POST" })).headers.get("x-middleware-next"), "1");
		assert.equal(proxy(request("http://192.168.1.10:3000/_next/static/chunks/app.js")).headers.get("x-middleware-next"), "1");
		assert.equal(proxy(request("http://192.168.1.10:3000/favicon.ico")).headers.get("x-middleware-next"), "1");
		const token = lanCookieToken();
		const cookie = { cookie: `${LAN_SESSION_COOKIE}=${token}` };
		assert.equal(proxy(request("http://192.168.1.10:3000/", { headers: cookie })).headers.get("x-middleware-next"), "1");
		assert.equal(proxy(request("http://192.168.1.10:3000/api/chats", { headers: cookie })).headers.get("x-middleware-next"), "1");
		const pairedAgain = proxy(request("http://192.168.1.10:3000/pair", { headers: cookie }));
		assert.equal(pairedAgain.status, 307);
		assert.equal(pairedAgain.headers.get("location"), "http://192.168.1.10:3000/");
	});
});

test("pair -> status -> revoke API flow issues cookies, refreshes codes, and invalidates all old cookies", async () => {
	const env = envFor("routes");
	await withEnv(env, async () => {
		const pairRoute = await import("../app/api/lan/pair/route.ts");
		const statusRoute = await import("../app/api/lan/status/route.ts");
		const rotateRoute = await import("../app/api/lan/pairing/rotate/route.ts");
		const revokeRoute = await import("../app/api/lan/revoke/route.ts");
		const { ensureLanPairingFile } = await import("../src/server/lan-access.ts");
		ensureLanPairingFile();
		const current = JSON.parse(fs.readFileSync(env.LH_LAN_PAIRING_FILE!, "utf8")) as LanPairingRecord;
		const host = "http://192.168.1.10:3000";
		const bad = await pairRoute.POST(new Request(`${host}/api/lan/pair`, { method: "POST", headers: { "content-type": "application/json", origin: host }, body: JSON.stringify({ code: "00000000" === current.code ? "11111111" : "00000000" }) }));
		assert.equal(bad.status, 401);
		const paired = await pairRoute.POST(new Request(`${host}/api/lan/pair`, { method: "POST", headers: { "content-type": "application/json", origin: host }, body: JSON.stringify({ code: current.code }) }));
		assert.equal(paired.status, 200);
		const setCookie = paired.headers.get("set-cookie")!;
		assert.match(setCookie, new RegExp(`^${LAN_SESSION_COOKIE}=`));
		const cookie = setCookie.split(";")[0]!;
		const status = await statusRoute.GET(new Request(`${host}/api/lan/status`, { headers: { cookie } }));
		assert.equal(status.status, 200);
		const statusBody = await status.json();
		assert.equal(statusBody.pairing.code, current.code);
		const rotated = await rotateRoute.POST(new Request(`${host}/api/lan/pairing/rotate`, { method: "POST", headers: { cookie, origin: host } }));
		assert.equal(rotated.status, 200);
		const rotatedBody = await rotated.json();
		assert.notEqual(rotatedBody.pairing.code, current.code);
		const revoked = await revokeRoute.POST(new Request(`${host}/api/lan/revoke`, { method: "POST", headers: { cookie: setCookie.split(";")[0]!, origin: host } }));
		assert.equal(revoked.status, 200);
		const freshCookie = revoked.headers.get("set-cookie")!.split(";")[0]!;
		assert.notEqual(freshCookie, cookie);
		const oldStatus = await statusRoute.GET(new Request(`${host}/api/lan/status`, { headers: { cookie } }));
		assert.equal(oldStatus.status, 401, "the old device cookie is instantly revoked");
		const newStatus = await statusRoute.GET(new Request(`${host}/api/lan/status`, { headers: { cookie: freshCookie } }));
		assert.equal(newStatus.status, 200, "the revoking device receives a fresh cookie");
	});
});

test("standalone pairing page is localized and embeds error text safely", () => {
	const zh = lanPairingPageHtml("zh-CN,zh;q=0.9");
	assert.match(zh, /lang="zh-CN"/);
	assert.match(zh, /配对并继续/);
	const en = lanPairingPageHtml("en-US,en;q=0.9");
	assert.match(en, /lang="en"/);
	assert.match(en, /Pair and continue/);
	assert.doesNotMatch(zh, /<\/script><script>/);
});
