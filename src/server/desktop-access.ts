import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isIP } from "node:net";

export const LAN_SESSION_COOKIE = "lh_lan_session";
const LAN_DEVICE_CONTEXT = "learnharness-lan-device-v1";

/** LAN mode is explicitly enabled by the deployment script. With it off,
 * every existing browser/dev/desktop access path is unchanged. */
export function lanModeEnabled(env: Record<string, string | undefined> = process.env): boolean {
	return env.LH_LAN_MODE === "1";
}

function lanSecretFile(env: Record<string, string | undefined>): string {
	if (env.LH_LAN_SECRET_FILE) return path.resolve(env.LH_LAN_SECRET_FILE);
	const auth = env.LH_AUTH_FILE ? path.resolve(env.LH_AUTH_FILE) : path.join(process.cwd(), "auth.json");
	return path.join(path.dirname(auth), "lan-secret");
}

function validSecret(value: string | undefined): value is string {
	return typeof value === "string" && value.trim().length >= 32 && !/\s/.test(value);
}

/** The cookie signing key survives restarts. Env wins; otherwise the
 * deployment's config file is used, generated once on first need. */
export function lanSecret(env: Record<string, string | undefined> = process.env): string {
	if (validSecret(env.LH_LAN_SECRET)) return env.LH_LAN_SECRET.trim();
	const file = lanSecretFile(env);
	try {
		const stored = fs.readFileSync(/* turbopackIgnore: true */ file, "utf8").trim();
		if (validSecret(stored)) {
			if (env === process.env) env.LH_LAN_SECRET = stored;
			return stored;
		}
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
	}
	const generated = randomBytes(32).toString("base64url");
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.writeFileSync(/* turbopackIgnore: true */ file, generated + "\n", { encoding: "utf8", mode: 0o600 });
	if (env === process.env) env.LH_LAN_SECRET = generated;
	return generated;
}

export function lanCookieToken(env: Record<string, string | undefined> = process.env): string {
	return createHmac("sha256", lanSecret(env)).update(LAN_DEVICE_CONTEXT).digest("base64url");
}

export function lanCookieHeader(env: Record<string, string | undefined> = process.env): string {
	return `${LAN_SESSION_COOKIE}=${lanCookieToken(env)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${180 * 24 * 60 * 60}`;
}

function cookieValue(headers: Headers, name: string): string | undefined {
	const raw = headers.get("cookie");
	if (!raw) return undefined;
	for (const part of raw.split(";")) {
		const split = part.indexOf("=");
		if (split < 0) continue;
		if (part.slice(0, split).trim() === name) return part.slice(split + 1).trim();
	}
	return undefined;
}

export function lanSessionAuthorized(headers: Headers, env: Record<string, string | undefined> = process.env): boolean {
	if (!lanModeEnabled(env)) return true;
	const supplied = cookieValue(headers, LAN_SESSION_COOKIE);
	if (!supplied) return false;
	const actual = Buffer.from(supplied);
	const wanted = Buffer.from(lanCookieToken(env));
	return actual.length === wanted.length && timingSafeEqual(actual, wanted);
}

/** Rotate the signing key, invalidating every old device cookie, and issue a
 * fresh cookie for the caller that performed the revocation. */
export function rotateLanSecret(env: Record<string, string | undefined> = process.env): string {
	const generated = randomBytes(32).toString("base64url");
	const file = lanSecretFile(env);
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.writeFileSync(/* turbopackIgnore: true */ file, generated + "\n", { encoding: "utf8", mode: 0o600 });
	if (env === process.env) env.LH_LAN_SECRET = generated;
	else env.LH_LAN_SECRET = generated;
	return generated;
}

/** Browser-only mode: `next dev` / `next start` without the desktop shell's
 * per-launch secret. */
export function browserOnlyMode(env: Record<string, string | undefined> = process.env): boolean {
	return env.LH_DESKTOP_SERVER !== "1" && !env.LH_DESKTOP_API_SECRET;
}

/** Per-launch desktop HTTP capability. This is not an OS-user malware
 * boundary and is not an OAuth credential. Browser-only mode is checked by
 * browserAPIRefusal instead. */
export function desktopAPIAuthorized(
	headers: Headers,
	env: Record<string, string | undefined> = process.env,
): boolean {
	const expected = env.LH_DESKTOP_API_SECRET;
	if (browserOnlyMode(env)) return true;
	if (!expected || expected.length < 64) return false;
	const supplied = headers.get("x-learnharness-desktop");
	if (!supplied) return false;
	const actual = Buffer.from(supplied);
	const wanted = Buffer.from(expected);
	return actual.length === wanted.length && timingSafeEqual(actual, wanted);
}

/** Same-origin browser controls, not user authentication. Web/dev deliberately
 * retains the existing shared-server/API-key trust model. Never trust forwarded
 * origins or add CORS grants here. A public deployment needs its own access gate. */
export function subscriptionRequestOrigin(request: Request): string | undefined {
	try {
		const url = new URL(request.url);
		const host = request.headers.get("host") ?? url.host;
		const addressed = new URL(`${url.protocol}//${host}`);
		if (!["http:", "https:"].includes(addressed.protocol) || addressed.username || addressed.password || addressed.pathname !== "/" || addressed.search || addressed.hash) return;
		return addressed.origin;
	} catch { return; }
}

/** DNS rebinding needs an attacker-owned DNS name, so localhost names and IP
 * literals are always safe. Any other name must be listed in LH_ALLOWED_HOSTS
 * (comma-separated, case-insensitive, port ignored). */
export function browserHostAllowed(host: string | null, env: Record<string, string | undefined> = process.env): boolean {
	if (!host) return false;
	let hostname: string;
	try {
		hostname = new URL(`http://${host}`).hostname.toLowerCase();
	} catch {
		return false;
	}
	if (hostname === "localhost" || hostname.endsWith(".localhost")) return true;
	if (isIP(hostname.replace(/^\[|\]$/g, "")) !== 0) return true;
	const allowed = (env.LH_ALLOWED_HOSTS ?? "").split(",").map((name) => name.trim().toLowerCase()).filter(Boolean);
	return allowed.includes(hostname);
}

/** Shared by Proxy and the streamed document route that deliberately bypasses
 * Proxy's truncated body clone. Check before any route-specific work. */
export function apiRequestRefusal(request: Request, env: Record<string, string | undefined> = process.env): string | undefined {
	if (lanModeEnabled(env) && !lanSessionAuthorized(request.headers, env)) {
		return "Pair this device with LearnHarness before using the API.";
	}
	if (browserOnlyMode(env)) return browserAPIRefusal(request, env);
	if (!desktopAPIAuthorized(request.headers, env)) return "Desktop API access requires the trusted LearnHarness window.";
}

/** The pairing exchange is the one API that accepts an unauthenticated
 * caller in LAN mode. It still enforces Host and same-origin write checks;
 * the short-lived pairing code is the credential being exchanged. */
export function pairingRequestRefusal(request: Request, env: Record<string, string | undefined> = process.env): string | undefined {
	if (!lanModeEnabled(env)) return "LAN pairing is disabled.";
	if (!browserHostAllowed(request.headers.get("host") ?? new URL(request.url).host, env)) {
		return "This host name is not allowed. Use the server's LAN IP address.";
	}
	if (request.method.toUpperCase() === "POST") {
		const site = request.headers.get("sec-fetch-site");
		const origin = request.headers.get("origin");
		if ((site !== null && site !== "same-origin") || (origin !== null && origin !== subscriptionRequestOrigin(request))) {
			return "Cross-site pairing requests are not allowed.";
		}
	}
	return undefined;
}

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Browser-only API gate: a Host check against DNS rebinding and a
 * cross-site check on writes. Writes without Origin or Sec-Fetch-Site come
 * from non-browser clients and are allowed. Returns the refusal, if any. */
export function browserAPIRefusal(request: Request, env: Record<string, string | undefined> = process.env): string | undefined {
	if (!browserHostAllowed(request.headers.get("host") ?? new URL(request.url).host, env)) {
		return "This host name is not allowed. Use localhost or an IP address, or add the name to LH_ALLOWED_HOSTS.";
	}
	if (READ_METHODS.has(request.method.toUpperCase())) return;
	const site = request.headers.get("sec-fetch-site");
	const origin = request.headers.get("origin");
	if ((site !== null && site !== "same-origin") || (origin !== null && origin !== subscriptionRequestOrigin(request))) {
		return "Cross-site requests to the LearnHarness API are not allowed.";
	}
}
