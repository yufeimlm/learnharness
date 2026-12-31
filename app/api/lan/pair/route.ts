/** Exchange the short-lived pairing code for the HttpOnly device cookie. */
import { lanCookieHeader, lanModeEnabled, pairingRequestRefusal, verifyLanPairingCode } from "@/src/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
	if (!lanModeEnabled()) return Response.json({ error: "LAN pairing is disabled." }, { status: 404, headers: { "Cache-Control": "no-store" } });
	const refusal = pairingRequestRefusal(request);
	if (refusal) return Response.json({ error: refusal }, { status: 403, headers: { "Cache-Control": "no-store" } });
	if (Number(request.headers.get("content-length") ?? 0) > 2048) return Response.json({ error: "Pairing request is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
	let body: { code?: unknown };
	try { body = await request.json() as { code?: unknown }; }
	catch { return Response.json({ error: "Invalid pairing request." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
	const verdict = verifyLanPairingCode(body?.code);
	if (!verdict.ok) {
		if (verdict.reason === "locked") {
			return Response.json({ error: "Too many pairing attempts. Wait and try again." }, {
				status: 429,
				headers: { "Cache-Control": "no-store", "Retry-After": String(verdict.retryAfterSeconds ?? 60) },
			});
		}
		return Response.json({ error: verdict.reason === "expired" ? "Pairing code expired." : "Pairing code is incorrect." }, { status: 401, headers: { "Cache-Control": "no-store" } });
	}
	return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store", "Set-Cookie": lanCookieHeader() } });
}
