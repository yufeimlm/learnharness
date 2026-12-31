import React from "react";
(globalThis as Record<string, unknown>).React = React;
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { LocaleProvider } from "../lib/i18n/provider.tsx";
import { LanguageSettings } from "../components/settings/language-settings.tsx";

describe("locale provider and language control", () => {
	it("renders the language control in the active interface language", () => {
		const zh = renderToStaticMarkup(
			<LocaleProvider locale="zh-CN">
				<LanguageSettings value="zh-CN" onChange={() => {}} />
			</LocaleProvider>,
		);
		assert.match(zh, /界面语言/);
		assert.match(zh, /简体中文/);
		assert.match(zh, /data-testid="ui-language-zh-CN"/);
		assert.match(zh, /aria-checked="true"/);

		const en = renderToStaticMarkup(
			<LocaleProvider locale="en">
				<LanguageSettings value="en" onChange={() => {}} />
			</LocaleProvider>,
		);
		assert.match(en, /Interface language/);
		assert.match(en, /English/);
		assert.match(en, /data-testid="ui-language-en"/);
	});

	it("keeps a stable English fallback outside a locale provider", () => {
		const fallback = renderToStaticMarkup(<LanguageSettings value="en" onChange={() => {}} />);
		assert.match(fallback, /Interface language/);
		assert.match(fallback, /Changes the language of the LearnHarness interface/);
	});
});
