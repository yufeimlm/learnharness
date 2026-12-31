import { apiRequestRefusal, lanStatus, rotateLanPairingCode } from "@/src/server";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
	const refusal = apiRequestRefusal(request);
	if (refusal) return Response.json({ error: refusal }, { status: refusal.includes("Pair this device") ? 401 : 403, headers: { "Cache-Control": "no-store" } });
	rotateLanPairingCode();
	return Response.json(lanStatus(), { headers: { "Cache-Control": "no-store" } });
}
