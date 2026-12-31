import type { AppLocale, MessageKey, Translate, TranslationParams } from "./i18n/index";

/** Stable codes returned by first-party core APIs. Existing codes are kept
 *  verbatim; adding a code here is additive to the HTTP contract. */
export const API_ERROR_MESSAGE_KEYS = {
	"not_found": "errors.api.notFound",
	"bad_mode": "errors.api.badMode",
	"turn_in_flight": "errors.api.turnInFlight",
	"jobs_running": "errors.api.jobsRunning",
	"extraction_winding_down": "errors.api.extractionWindingDown",
	"chat_deletion_pending": "errors.api.chatDeletionPending",
	"folder_deletion_pending": "errors.api.folderDeletionPending",
	"folder_scope_changed": "errors.api.folderScopeChanged",
	"invalid_source_deletion": "errors.api.invalidSourceDeletion",
	"bad_folder_scope": "errors.api.badFolderScope",
	"record-kind-unavailable": "errors.api.recordKindUnavailable",
	"record-extraction-disabled": "errors.api.recordExtractionDisabled",
	"purge-unsupported": "errors.api.purgeUnsupported",
	"purge_failed": "errors.api.purgeFailed",
	"extraction_running": "errors.api.extractionRunning",
	"extraction-failed": "errors.api.extractionFailed",
	"model_unavailable": "errors.api.modelUnavailable",
	"models_not_configured": "errors.api.modelsNotConfigured",
	"provider_key_missing": "errors.api.providerKeyMissing",
	"invalid_json": "errors.api.invalidJson",
	"settings_invalid": "errors.api.settingsInvalid",
	"settings_invalid_field": "errors.api.settingsInvalidField",
	"settings_unknown_section": "errors.api.settingsUnknownSection",
	"settings_model_provider_unavailable": "errors.api.settingsModelProviderUnavailable",
	"settings_model_not_found": "errors.api.settingsModelNotFound",
	"settings_theme_not_found": "errors.api.settingsThemeNotFound",
	"settings_credential_clear_failed": "errors.api.settingsCredentialClearFailed",
	"settings_save_failed": "errors.api.settingsSaveFailed",
	"key_unknown": "errors.api.keyUnknown",
	"key_invalid_format": "errors.api.keyInvalidFormat",
	"key_custom_editor_required": "errors.api.keyCustomEditor",
	"auth_storage_unavailable": "errors.api.authStorageUnavailable",
	"custom_provider_stale": "errors.api.customProviderStale",
	"custom_provider_forbidden": "errors.api.customProviderForbidden",
	"custom_provider_invalid": "errors.api.customProviderInvalid",
	"custom_provider_not_configured": "errors.api.customProviderNotConfigured",
	"custom_provider_discovery_failed": "errors.api.customProviderDiscoveryFailed",
	"custom_provider_no_models": "errors.api.customProviderNoModels",
	"custom_provider_too_large": "errors.api.customProviderTooLarge",
	"custom_provider_save_failed": "errors.api.customProviderSaveFailed",
	"source_org_read_failed": "errors.api.sourceOrgReadFailed",
	"source_org_save_failed": "errors.api.sourceOrgSaveFailed",
	"source_org_invalid_request": "errors.api.sourceOrgInvalidRequest",
	"source_org_request_too_large": "errors.api.sourceOrgRequestTooLarge",
	"source_org_action_rejected": "errors.api.sourceOrgActionRejected",
	"source_delete_incomplete": "errors.api.sourceDeleteIncomplete",
	"folder_delete_incomplete": "errors.api.folderDeleteIncomplete",
	"extraction_invalid_request": "errors.api.extractionInvalidRequest",
	"extraction_not_supported": "errors.api.extractionNotSupported",
	"extraction_start_failed": "errors.api.extractionStartFailed",
	"import_too_large": "errors.api.importTooLarge",
	"import_unreadable_upload": "errors.api.importUnreadableUpload",
	"import_no_files": "errors.api.importNoFiles",
	"import_invalid_paths": "errors.api.importInvalidPaths",
	"import_unsafe_path": "errors.api.importUnsafePath",
	"import_unsupported_type": "errors.api.importUnsupportedType",
	"import_not_text": "errors.api.importNotText",
	"import_pdf_unreadable": "errors.api.importPdfUnreadable",
	"import_pdf_too_long": "errors.api.importPdfTooLong",
	"import_pdf_scanned": "errors.api.importPdfScanned",
	"import_partial": "errors.api.importPartial",
	"import_aborted": "errors.api.importAborted",
	"import_busy": "errors.api.importBusy",
	"import_failed": "errors.api.importFailed",
	"catalog_unavailable": "errors.api.catalogUnavailable",
	"catalog_disabled": "errors.api.catalogDisabled",
	"catalog_release_changed": "errors.api.catalogReleaseChanged",
	"catalog_invalid_request": "errors.api.catalogInvalidRequest",
	"catalog_request_failed": "errors.api.catalogRequestFailed",
	"catalog_readme_unavailable": "errors.api.catalogReadmeUnavailable",
	"model_catalog_refresh_failed": "errors.api.modelCatalogRefreshFailed",
} as const satisfies Record<string, MessageKey>;

export type ApiErrorCode = keyof typeof API_ERROR_MESSAGE_KEYS;
export type ApiErrorParams = Record<string, string | number>;

function knownCode(value: unknown): value is ApiErrorCode {
	return typeof value === "string" && Object.prototype.hasOwnProperty.call(API_ERROR_MESSAGE_KEYS, value);
}

function nonEmptyString(value: unknown): string | null {
	return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function scalarParams(value: unknown): ApiErrorParams {
	if (!value || typeof value !== "object" || Array.isArray(value)) return {};
	const out: ApiErrorParams = {};
	for (const [name, entry] of Object.entries(value as Record<string, unknown>)) {
		if (typeof entry === "string" || (typeof entry === "number" && Number.isFinite(entry))) out[name] = entry;
	}
	return out;
}

const PLACEHOLDER = /\{([a-zA-Z0-9_]+)\}/g;

function translateTemplate(t: Translate, key: MessageKey, params: ApiErrorParams): string | null {
	const template = t(key);
	const required = [...template.matchAll(PLACEHOLDER)].map((match) => match[1]!);
	if (required.some((name) => !Object.prototype.hasOwnProperty.call(params, name))) return null;
	return t(key, params as TranslationParams);
}

export interface FormatApiErrorOptions {
	locale: AppLocale;
	t: Translate;
	/** Parsed JSON response body, if any. */
	body?: unknown;
	/** HTTP status for fallbacks. Omit for per-item failures without an HTTP status. */
	status?: number;
	/** Localized operation fallback; always includes actionable next steps. */
	fallbackKey: MessageKey;
	/** Existing English fallback, retained so English behavior does not change. */
	legacyFallbackKey?: MessageKey;
	/** Extra fallback parameters (for example a key name). */
	params?: ApiErrorParams;
}

/**
 * Turn a core API failure into the one line a first-party surface displays.
 *
 * Chinese uses a whitelisted stable code (never the English message text) and
 * falls back to the operation's localized guidance plus the HTTP status.
 * English keeps the server's original `error` whenever one exists, preserving
 * existing wording. An explicit `detail` is verbatim external text: it is
 * appended only in Chinese and is never translated or synthesized from `error`.
 */
export function formatApiError({ locale, t, body, status, fallbackKey, legacyFallbackKey, params = {} }: FormatApiErrorOptions): string {
	const record = body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : null;
	const rawError = nonEmptyString(record?.error);
	const statusParams: ApiErrorParams = status === undefined ? {} : { status };

	if (locale !== "zh-CN") {
		if (rawError !== null) return rawError;
		if (knownCode(record?.code)) {
			const fromCode = translateTemplate(t, API_ERROR_MESSAGE_KEYS[record.code], { ...scalarParams(record.params), ...statusParams });
			if (fromCode !== null) return fromCode;
		}
		return t(legacyFallbackKey ?? fallbackKey, { ...params, ...statusParams });
	}

	let text: string | null = null;
	if (knownCode(record?.code)) {
		text = translateTemplate(t, API_ERROR_MESSAGE_KEYS[record.code], { ...scalarParams(record.params), ...statusParams });
	}
	if (text === null) text = t(fallbackKey, { ...params, ...statusParams });
	const detail = nonEmptyString(record?.detail);
	return detail === null ? text : `${text}\n${detail}`;
}
