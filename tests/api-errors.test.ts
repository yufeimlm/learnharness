import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { API_ERROR_MESSAGE_KEYS, formatApiError } from "../lib/api-errors.ts";
import { createTranslator, enMessages, zhCNMessages } from "../lib/i18n/index.ts";

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "lh-api-errors-"));
process.env.LH_DATA_DIR = directory;
process.env.LH_AUTH_FILE = path.join(directory, "auth.json");
process.env.LH_IGNORE_ENV_KEYS = "1";
fs.writeFileSync(process.env.LH_AUTH_FILE, "{}");

const tEn = createTranslator("en");
const tZh = createTranslator("zh-CN");

after(() => fs.rmSync(directory, { recursive: true, force: true }));

test("every stable API error code has paired English and Chinese copy", () => {
	for (const [code, key] of Object.entries(API_ERROR_MESSAGE_KEYS)) {
		assert.equal(typeof enMessages[key], "string", `${code} has English copy`);
		assert.equal(typeof zhCNMessages[key], "string", `${code} has Chinese copy`);
	}
});

test("English keeps the raw server error while Chinese renders the stable code", () => {
	const body = { code: "provider_key_missing", error: "No OpenRouter key is set — add one in Settings → Providers", params: { provider: "openrouter" } };
	assert.equal(formatApiError({
		locale: "en", t: tEn, body, status: 503, fallbackKey: "errors.fallback.extractionStart",
	}), body.error, "English preserves the original server wording");
	const zh = formatApiError({
		locale: "zh-CN", t: tZh, body, status: 503, fallbackKey: "errors.fallback.extractionStart",
	});
	assert.match(zh, /提供方 openrouter 尚未设置密钥/);
	assert.doesNotMatch(zh, /No OpenRouter key|Settings/);
});

test("Chinese falls back to the localized operation guidance with HTTP status for unknown or legacy errors", () => {
	const unknown = formatApiError({
		locale: "zh-CN", t: tZh,
		body: { code: "future_code", error: "Raw English detail" },
		status: 502,
		fallbackKey: "errors.fallback.keySave",
	});
	assert.match(unknown, /保存密钥失败（HTTP 502）/);
	assert.doesNotMatch(unknown, /Raw English|future_code/);
	const legacy = formatApiError({
		locale: "zh-CN", t: tZh, body: { error: "Old English error" }, status: 404, fallbackKey: "errors.fallback.catalogLoad",
	});
	assert.match(legacy, /无法加载社区插件目录（HTTP 404）/);
	assert.doesNotMatch(legacy, /Old English/);
	assert.equal(formatApiError({
		locale: "en", t: tEn, body: { error: "Old English error" }, status: 404, fallbackKey: "errors.fallback.catalogLoad",
	}), "Old English error");
});

test("missing required parameters never leak placeholders, and prototype names are not codes", () => {
	const missing = formatApiError({
		locale: "zh-CN", t: tZh, body: { code: "settings_model_not_found", error: "No model" },
		status: 400, fallbackKey: "errors.fallback.settingsSave",
	});
	assert.doesNotMatch(missing, /\{provider\}|\{model\}/);
	assert.match(missing, /HTTP 400/);
	const proto = formatApiError({
		locale: "zh-CN", t: tZh, body: { code: "__proto__", error: "Nope" }, status: 400, fallbackKey: "errors.fallback.settingsSave",
	});
	assert.match(proto, /保存设置失败（HTTP 400）/);
	assert.doesNotMatch(proto, /Nope/);
});

test("explicit external detail stays verbatim after localized copy, and never duplicates English", () => {
	const body = { code: "import_failed", error: "Provider exploded", detail: "Provider exploded: upstream 429" };
	const zh = formatApiError({ locale: "zh-CN", t: tZh, body, fallbackKey: "errors.fallback.importFile" });
	assert.ok(zh.endsWith("\nProvider exploded: upstream 429"));
	assert.match(zh, /文件未能导入/);
	const en = formatApiError({ locale: "en", t: tEn, body, fallbackKey: "errors.fallback.importFile" });
	assert.equal(en, "Provider exploded");
});

test("settings validation responses add code and params while retaining error and HTTP status", async () => {
	const { PUT } = await import("../app/api/settings/[section]/route.ts");
	const bad = await PUT(new Request("http://localhost/api/settings/general", {
		method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ uiLanguage: "fr" }),
	}), { params: Promise.resolve({ section: "general" }) });
	assert.equal(bad.status, 400);
	assert.deepEqual(await bad.json(), {
		error: 'uiLanguage must be "en" or "zh-CN"',
		code: "settings_invalid_field",
		params: { field: "uiLanguage" },
	});

	const missing = await PUT(new Request("http://localhost/api/settings/not-a-section", {
		method: "PUT", headers: { "content-type": "application/json" }, body: "{}",
	}), { params: Promise.resolve({ section: "not-a-section" }) });
	assert.equal(missing.status, 404);
	const body = await missing.json() as { error: string; code: string; params: { section: string } };
	assert.equal(body.code, "settings_unknown_section");
	assert.equal(body.params.section, "not-a-section");
	assert.match(body.error, /unknown settings section/);
});

test("model settings validation identifies an unavailable provider without relying on its English message", async () => {
	const { validateModelsSettings } = await import("../src/server/model-catalog.ts");
	const verdict = validateModelsSettings({ strong: { model: { provider: "not-a-configured-provider", id: "example-model" } } });
	assert.equal(verdict.ok, false);
	if (verdict.ok) return;
	assert.equal(verdict.code, "settings_model_provider_unavailable");
	assert.equal(verdict.params?.provider, "not-a-configured-provider");
	assert.match(verdict.error, /Unknown provider/);
	const zh = formatApiError({
		locale: "zh-CN", t: tZh, status: 400, body: { code: verdict.code, error: verdict.error, params: verdict.params },
		fallbackKey: "errors.fallback.settingsSave",
	});
	assert.match(zh, /提供方“not-a-configured-provider”尚未配置/);
});

test("source organization route adds stable conflict codes and keeps the original error", async () => {
	const { POST } = await import("../app/api/graph/sources/route.ts");
	const missing = await POST(new Request("http://localhost/api/graph/sources", {
		method: "POST", headers: { "content-type": "application/json" },
		body: JSON.stringify({ action: "rename-source", id: "missing-source", name: "Renamed" }),
	}));
	assert.equal(missing.status, 400);
	const body = await missing.json() as { error: string; code: string };
	assert.equal(body.code, "not_found");
	assert.equal(body.error, "Source no longer exists.");
});

test("key failures add actionable codes while preserving the legacy error text", async () => {
	const { PUT } = await import("../app/api/keys/[id]/route.ts");
	const badShape = await PUT(new Request("http://localhost/api/keys/TAVILY_API_KEY", {
		method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ value: "short" }),
	}), { params: Promise.resolve({ id: "TAVILY_API_KEY" }) });
	assert.equal(badShape.status, 400);
	assert.deepEqual(await badShape.json(), {
		error: 'TAVILY_API_KEY must start with "tvly-" (Tavily\'s key format)',
		code: "key_invalid_format",
		params: { key: "TAVILY_API_KEY" },
	});

	const unknown = await PUT(new Request("http://localhost/api/keys/NOT_A_REAL_KEY", {
		method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ value: "x" }),
	}), { params: Promise.resolve({ id: "NOT_A_REAL_KEY" }) });
	assert.equal(unknown.status, 404);
	const unknownBody = await unknown.json() as { error: string; code: string; params: { key: string } };
	assert.equal(unknownBody.code, "key_unknown");
	assert.equal(unknownBody.params.key, "NOT_A_REAL_KEY");
	assert.match(unknownBody.error, /unknown key/);
});

test("extraction UI localizes coded conflicts and keeps uncoded 409 as the benign running case", async () => {
	const { requestExtract } = await import("../components/extraction-coverage.tsx");
	const originalFetch = globalThis.fetch;
	try {
		globalThis.fetch = (async () => Response.json({ code: "record-extraction-disabled", error: "Extraction into Knowledge Graph is turned off" }, { status: 409 })) as typeof fetch;
		const disabled = await requestExtract("chat-1", tZh, "zh-CN");
		assert.equal(disabled.ok, false);
		assert.match(disabled.ok ? "" : disabled.error, /知识图谱提取已关闭/);
		assert.doesNotMatch(disabled.ok ? "" : disabled.error, /Extraction into/);

		globalThis.fetch = (async () => Response.json({ code: "extraction_running", error: "An extraction run is already in flight" }, { status: 409 })) as typeof fetch;
		assert.deepEqual(await requestExtract("chat-1", tZh, "zh-CN"), { ok: true, started: false, running: true });
		globalThis.fetch = (async () => Response.json({ error: "An extraction run is already in flight" }, { status: 409 })) as typeof fetch;
		assert.deepEqual(await requestExtract("chat-1", tZh, "zh-CN"), { ok: true, started: false, running: true });

		globalThis.fetch = (async () => Response.json({ error: "Raw upstream failure" }, { status: 503 })) as typeof fetch;
		const unknown = await requestExtract("chat-1", tZh, "zh-CN");
		assert.match(unknown.ok ? "" : unknown.error, /提取未能启动（HTTP 503）/);
		assert.doesNotMatch(unknown.ok ? "" : unknown.error, /Raw upstream/);
	} finally {
		globalThis.fetch = originalFetch;
	}
});

test("import transport and queue localize failures without changing English wording", async () => {
	const { postNotesImport } = await import("../components/notes-import.tsx");
	const { createNotesImportQueue } = await import("../components/notes-import-queue.ts");
	const originalFetch = globalThis.fetch;
	try {
		globalThis.fetch = (async () => Response.json({ results: [], error: "Too big. Max 25 MB.", code: "import_too_large" }, { status: 413 })) as typeof fetch;
		const file = new File(["note"], "note.md", { type: "text/markdown" });
		await assert.rejects(() => postNotesImport([file], tZh, "zh-CN"), (error: Error) => {
			assert.match(error.message, /导入内容超过大小限制/);
			assert.doesNotMatch(error.message, /Too big/);
			return true;
		});
		globalThis.fetch = (async () => Response.json({ results: [], error: "Raw legacy import failure" }, { status: 500 })) as typeof fetch;
		await assert.rejects(() => postNotesImport([file], tZh, "zh-CN"), (error: Error) => {
			assert.match(error.message, /导入请求失败（HTTP 500）/);
			assert.doesNotMatch(error.message, /Raw legacy/);
			return true;
		});
		globalThis.fetch = (async () => Response.json({ results: [], error: "legacy failure" }, { status: 500 })) as typeof fetch;
		await assert.rejects(() => postNotesImport([file], tEn, "en"), (error: Error) => {
			assert.match(error.message, /Import request failed \(HTTP 500\): legacy failure\. Check the graph before retrying\./);
			return true;
		});

		const queue = createNotesImportQueue(async () => [{
			requestIndex: 0, filePath: "note.md", ok: false, outcome: "failed",
			error: "Provider exploded", code: "import_failed", detail: "Provider exploded: upstream 429",
		}]);
		queue.append([file], tZh, "zh-CN");
		await new Promise((resolve) => setTimeout(resolve, 0));
		const [line] = queue.getSnapshot().errors;
		assert.ok(line, "queue reports the failed import");
		assert.match(line, /note\.md: 文件未能导入/);
		assert.match(line, /Provider exploded: upstream 429/);
		assert.doesNotMatch(line, /import_failed/);
	} finally {
		globalThis.fetch = originalFetch;
	}
});
