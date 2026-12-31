import type { ApiErrorCode, ApiErrorParams } from "../../lib/api-errors.ts";

/** Additive failure envelope for first-party core APIs.
 *  `error` remains the original English compatibility field; `code` and
 *  structured `params` let localized clients render the failure without
 *  inspecting English prose. `detail` is reserved for verbatim external text. */
export function errorResponse(
	status: number,
	code: ApiErrorCode,
	error: string,
	options: { params?: ApiErrorParams; detail?: string; extra?: Record<string, unknown> } = {},
): Response {
	const params = options.params && Object.keys(options.params).length > 0 ? { params: options.params } : {};
	const detail = options.detail && options.detail.trim().length > 0 ? { detail: options.detail } : {};
	return Response.json({ ...options.extra, error, code, ...params, ...detail }, { status });
}
