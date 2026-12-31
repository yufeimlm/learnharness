/** Minimal unauthenticated probe for the Android setup screen. It never
 * returns sessions, settings, paths or credentials. */
import { lanModeEnabled } from "@/src/server";

export const dynamic = "force-dynamic";

export function GET() {
	return Response.json({ ok: true, app: "LearnHarness", lan: lanModeEnabled() }, { headers: { "Cache-Control": "no-store" } });
}
