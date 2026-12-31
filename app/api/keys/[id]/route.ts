/**
 * PUT /api/keys/:id — save one key; DELETE — remove it (auth-keys wave,
 * 2026-09-19). `id` is the env-var/file key name (OPENROUTER_API_KEY, …).
 *
 * PUT body {value}: shape-gated (owner decision — bad pastes are 400s
 * naming the expected format, never stored; validation is SHAPE-ONLY, no
 * live pings). Saves take effect immediately (file + env reflected; no
 * restart). A var owned by the REAL env is persisted for later but NOT
 * reflected — the response's status row carries shadowedByEnv so the page
 * can explain why the saved key is not the live one.
 *
 * DELETE: gone from the file always; the env copy goes only when it was
 * the store's own reflection (a real env var stays — env wins). Idempotent
 * (absent key = success). Writable ids are the CURATED CATALOG ∪ THE
 * MODEL-PROVIDER env vars (provider-keys interlude); anything else is 404
 * — unknown file vars are preserved, not editable.
 *
 * An unreadable or corrupt auth.json fails both methods with a 500 and
 * leaves the file untouched (issue #523): no write starts from {}.
 */
import { AuthStorageError, isWritableAuthKey, deleteKey, saveKey } from "@/src/server";
import { CUSTOM_PROVIDER } from "@/src/core";
import { errorResponse } from "@/src/server";

export const dynamic = "force-dynamic";

const STORAGE_ERROR = "Authorization storage is unavailable. No changes were saved.";

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: Request, { params }: Params) {
	const { id } = await params;
	if (!isWritableAuthKey(id)) {
		return errorResponse(404, "key_unknown", `unknown key "${id}"`, { params: { key: id } });
	}
	let body: unknown;
	try {
		body = await req.json();
	} catch {
		return errorResponse(400, "invalid_json", "body must be JSON");
	}
	if (!body || typeof body !== "object" || Array.isArray(body) || typeof (body as { value?: unknown }).value !== "string") {
		return errorResponse(400, "key_invalid_format", "body must be {value: string}", { params: { key: id } });
	}
	try {
		const result = saveKey(id, (body as { value: string }).value);
		if (!result.ok) {
			const customEditor = id === CUSTOM_PROVIDER.envVar;
			return errorResponse(400, customEditor ? "key_custom_editor_required" : "key_invalid_format", result.error, customEditor ? undefined : { params: { key: id } });
		}
		return Response.json({ status: result.status });
	} catch (error) {
		if (!(error instanceof AuthStorageError)) throw error;
		return errorResponse(500, "auth_storage_unavailable", STORAGE_ERROR);
	}
}

export async function DELETE(_req: Request, { params }: Params) {
	const { id } = await params;
	if (!isWritableAuthKey(id)) {
		return errorResponse(404, "key_unknown", `unknown key "${id}"`, { params: { key: id } });
	}
	try {
		return Response.json({ status: deleteKey(id) });
	} catch (error) {
		if (!(error instanceof AuthStorageError)) throw error;
		return errorResponse(500, "auth_storage_unavailable", STORAGE_ERROR);
	}
}
