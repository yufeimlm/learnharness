import { apiRequestRefusal, lanCookieHeader, lanStatus, rotateLanSecret } from "@/src/server";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
	const refusal = apiRequestRefusal(request);
	if (refusal) return Response.json({ error: refusal }, { status: refusal.includes("Pair this device") ? 401 : 403, headers: { "Cache-Control": "no-store" } });
	rotateLanSecret();
	// The caller stays paired via a fresh cookie; every other device is now
	// unauthorized until it pairs again with the current code.
	return Response.json(lanStatus(), { headers: { "Cache-Control": "no-store", "Set-Cookie": lanCookieHeader() } });
}
