import { modelCatalogHttp, refreshConnectionCatalog, refreshModelCatalog } from "@/src/server";
import type { ModelCatalogHttpRefreshResponse } from "@/src/core";
import { errorResponse } from "@/src/server";

const headers = { "Cache-Control": "no-store" };

/**
 * The model picker's data (model-control wave): pi-ai's configured-provider
 * catalog as client-safe DTOs — id/name/cost/context/modality plus each
 * model's supported thinking levels. Reads bundled and locally saved
 * metadata; the existing connection catalogs still refresh independently.
 */
export async function GET() {
	// This response already refreshes its catalog readers. Still publish connection
	// status/authority changes, but don't invalidate the read that requested them.
	await refreshConnectionCatalog(undefined, { notifyCatalogReaders: false });
	return Response.json(modelCatalogHttp(), { headers });
}

/** Only this explicit action may contact pi.dev. The API Proxy guards it. */
export async function POST() {
	let outcome;
	try { outcome = await refreshModelCatalog(); }
	catch {
		const response = errorResponse(502, "model_catalog_refresh_failed", "Model catalog refresh failed");
		response.headers.set("Cache-Control", "no-store");
		return response;
	}
	return Response.json({ outcome, catalog: modelCatalogHttp() } satisfies ModelCatalogHttpRefreshResponse, { headers });
}
