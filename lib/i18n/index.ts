/**
 * Small, dependency-free application localization layer.
 *
 * Message keys are semantic and namespaced by feature. English is the source
 * catalog and the safe runtime fallback; zh-CN is checked against it so a
 * missing Chinese message is a compile/test failure rather than a blank UI.
 */

export const APP_LOCALES = ["en", "zh-CN"] as const;
export type AppLocale = (typeof APP_LOCALES)[number];
export const DEFAULT_APP_LOCALE: AppLocale = "en";

export function isAppLocale(value: unknown): value is AppLocale {
	return value === "en" || value === "zh-CN";
}

export type TranslationParams = Record<string, string | number>;
export type Translate = (key: MessageKey, params?: TranslationParams) => string;

export interface LocaleFormatters {
	dateTime: (value: Date | number | string, options?: Intl.DateTimeFormatOptions) => string;
	number: (value: number, options?: Intl.NumberFormatOptions) => string;
}

export { enMessages, zhCNMessages, type MessageKey } from "./messages";

import { enMessages, zhCNMessages, type MessageKey } from "./messages";

/** Replace `{name}` placeholders. Missing values stay visible instead of
 * printing "undefined"; callers can then spot an incomplete interpolation. */
export function interpolate(template: string, params?: TranslationParams): string {
	if (!params) return template;
	return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) =>
		Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
	);
}

export function createTranslator(locale: AppLocale): Translate {
	const catalog: Record<string, string> = locale === "zh-CN" ? zhCNMessages : enMessages;
	return (key, params) => interpolate(catalog[key] ?? enMessages[key] ?? key, params);
}

export function translate(locale: AppLocale, key: MessageKey, params?: TranslationParams): string {
	return createTranslator(locale)(key, params);
}

/** Locale-aware Intl formatting with a small cache of formatters. */
export function createFormatters(locale: AppLocale): LocaleFormatters {
	const tag = locale === "zh-CN" ? "zh-CN" : "en";
	return {
		dateTime: (value, options) => {
			const date = value instanceof Date ? value : new Date(value);
			if (Number.isNaN(date.getTime())) return String(value);
			return new Intl.DateTimeFormat(tag, options).format(date);
		},
		number: (value, options) => new Intl.NumberFormat(tag, options).format(value),
	};
}

export { translate as t };

/** Built-in backend definitions use canonical English labels. Their identity
 * (pluginId + label) is stable across saves, so presentation can localize
 * those known first-party labels without touching stored records. */
export function localizePluginLabel(label: string, pluginId: string | undefined, t: Translate): string {
	if (pluginId === "coding-questions" && label === "Coding question") return t("builtinPlugin.codingQuestions.labelQuestion");
	if (pluginId === "coding-questions" && label === "Coding problem") return t("builtinPlugin.codingQuestions.labelProblem");
	return label;
}
