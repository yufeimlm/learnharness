import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	APP_LOCALES,
	createFormatters,
	createTranslator,
	enMessages,
	interpolate,
	isAppLocale,
	translate,
	zhCNMessages,
	type MessageKey,
} from "../lib/i18n/index.ts";
import { sanitizeUserSettings } from "../src/core/settings.ts";
import { parseGeneralSettingsBody } from "../src/server/settings-body.ts";

const placeholders = (text: string) => [...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort();

describe("interface localization catalogs", () => {
	it("defines both supported locales and validates stored values strictly", () => {
		assert.deepEqual([...APP_LOCALES], ["en", "zh-CN"]);
		assert.equal(isAppLocale("en"), true);
		assert.equal(isAppLocale("zh-CN"), true);
		assert.equal(isAppLocale("zh"), false);
		assert.equal(isAppLocale(undefined), false);
	});

	it("has a nonempty Chinese message for every English key with matching placeholders", () => {
		const englishKeys = Object.keys(enMessages) as MessageKey[];
		for (const key of englishKeys) {
			const en = enMessages[key];
			const zh = zhCNMessages[key];
			assert.equal(typeof en, "string", `${key} has an English value`);
			assert.ok(en.trim().length > 0, `${key} English is nonempty`);
			assert.equal(typeof zh, "string", `missing zh-CN message: ${key}`);
			assert.ok(zh.trim().length > 0, `empty zh-CN message: ${key}`);
			assert.deepEqual(placeholders(zh), placeholders(en), `placeholder mismatch: ${key}`);
		}
		assert.equal(Object.keys(zhCNMessages).length, englishKeys.length, "zh-CN catalog has no orphan keys");
	});

	it("does not accidentally leave English copy untranslated", () => {
		const intentional = new Set<MessageKey>([
			"common.appName",
			"common.languageEnglish",
		]);
		for (const key of Object.keys(enMessages) as MessageKey[]) {
			if (intentional.has(key)) continue;
			const zh = zhCNMessages[key];
			const prose = zh.replace(/\{[a-zA-Z0-9_]+\}/g, "").trim();
			// Pure placeholder templates (for example "{action} {name}") and
			// short technical tokens have no prose to translate. Everything
			// that reads like an English sentence must contain Chinese.
			if (!/[A-Za-z]{2,}/.test(prose)) continue;
			assert.match(zh, /[\u3400-\u9fff]/, `English copy left untranslated: ${key}`);
		}
	});

	it("interpolates named parameters and keeps missing values visible", () => {
		assert.equal(interpolate("Saved {count} of {total}", { count: 2, total: 5 }), "Saved 2 of 5");
		assert.equal(interpolate("Hello {name}", {}), "Hello {name}");
		assert.equal(interpolate("Dollar $1 and {ok}", { ok: "yes" }), "Dollar $1 and yes");
	});

	it("returns the selected language and falls back to English for an unknown runtime key", () => {
		assert.equal(translate("en", "common.cancel"), "Cancel");
		assert.equal(translate("zh-CN", "common.cancel"), "取消");
		assert.equal(createTranslator("zh-CN")("common.requestFailed", { status: 502 }), "请求失败（HTTP 502）。");
		const unknown = "missing.key" as MessageKey;
		assert.equal(translate("zh-CN", unknown), "missing.key");
	});

	it("formats dates and numbers with the selected locale", () => {
		const zh = createFormatters("zh-CN");
		const en = createFormatters("en");
		assert.equal(en.number(1234567), "1,234,567");
		assert.match(zh.dateTime(new Date("2026-12-31T12:00:00Z"), { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }), /2026年12月31日/);
		assert.equal(en.dateTime("not-a-date"), "not-a-date");
	});
});

describe("uiLanguage preference validation", () => {
	it("accepts only supported locale ids and drops invalid stored values without touching other settings", () => {
		const accepted = sanitizeUserSettings({ version: 1, general: { autoUpdate: false, uiLanguage: "zh-CN" }, future: { keep: true } });
		assert.deepEqual(accepted?.general, { autoUpdate: false, uiLanguage: "zh-CN" });
		assert.deepEqual(accepted?.future, { keep: true });
		const invalid = sanitizeUserSettings({ version: 1, general: { autoUpdate: true, uiLanguage: "fr" } });
		assert.deepEqual(invalid?.general, { autoUpdate: true });
	});

	it("rejects unsupported values on the general settings API and accepts both locales", () => {
		const rejected = parseGeneralSettingsBody({ uiLanguage: "zh" });
		assert.equal(rejected.ok, false);
		assert.match(rejected.ok ? "" : rejected.error, /uiLanguage/);
		const zh = parseGeneralSettingsBody({ uiLanguage: "zh-CN" });
		assert.deepEqual(zh, { ok: true, settings: { uiLanguage: "zh-CN" } });
		const en = parseGeneralSettingsBody({ autoUpdate: false, uiLanguage: "en" });
		assert.deepEqual(en, { ok: true, settings: { autoUpdate: false, uiLanguage: "en" } });
	});
});
