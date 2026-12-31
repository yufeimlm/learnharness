import { NextResponse, type NextRequest } from "next/server";
import { apiRequestRefusal } from "./src/server/desktop-access.ts";
import { isLanPublicPath, lanModeEnabled, lanSessionAuthorized } from "./src/server/lan-access.ts";
import { lanPairingPageHtml } from "./src/server/lan-pair-page.ts";

/** Protects API methods, including SSE and spending/settings routes. The one
 * streamed document route enforces the identical all-method request policy
 * inside its handler, avoiding Next's silently truncated Proxy body clone.
 * No public callback or worker bypass: legitimate self-HTTP still needs the capability. */
export function proxy(request: NextRequest) {
	const pathname = request.nextUrl.pathname;
	const api = pathname === "/api" || pathname.startsWith("/api/");
	if (lanModeEnabled()) {
		if (pathname === "/pair") {
			if (lanSessionAuthorized(request.headers)) return NextResponse.redirect(new URL("/", request.url));
			return new Response(lanPairingPageHtml(request.headers.get("accept-language")), {
				status: 200,
				headers: {
					"Content-Type": "text/html; charset=utf-8",
					"Cache-Control": "no-store",
					"Referrer-Policy": "no-referrer",
					"Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
				},
			});
		}
		if (!isLanPublicPath(pathname) && !lanSessionAuthorized(request.headers)) {
			if (api) {
				return NextResponse.json(
					{ error: "Pair this device with LearnHarness before using the API." },
					{ status: 401, headers: { "Cache-Control": "no-store" } },
				);
			}
			return NextResponse.redirect(new URL("/pair", request.url));
		}
		if (isLanPublicPath(pathname)) return NextResponse.next();
	}
	if (!api) return NextResponse.next();
	const refusal = apiRequestRefusal(request);
	if (refusal) {
		return NextResponse.json(
			{ error: refusal },
			{ status: refusal === "Pair this device with LearnHarness before using the API." ? 401 : 403, headers: { "Cache-Control": "no-store" } },
		);
	}
	return NextResponse.next();
}

export const config = {
	// Run on documents too so LAN pairing can redirect unpaired pages. Static
	// build assets stay public; the streamed document endpoint still enforces
	// the same access guard inside its own handler.
	matcher: ["/((?!_next/static/|favicon\\.ico$|api/plugins/[^/]+/documents/markdown/?$).*)"],
};
