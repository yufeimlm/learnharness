"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import {
	createFormatters,
	createTranslator,
	DEFAULT_APP_LOCALE,
	type AppLocale,
	type LocaleFormatters,
	type Translate,
} from "./index";

export interface I18nContextValue {
	locale: AppLocale;
	t: Translate;
	format: LocaleFormatters;
}

const DEFAULT_VALUE: I18nContextValue = {
	locale: DEFAULT_APP_LOCALE,
	t: createTranslator(DEFAULT_APP_LOCALE),
	format: createFormatters(DEFAULT_APP_LOCALE),
};

const I18nContext = createContext<I18nContextValue>(DEFAULT_VALUE);

export function LocaleProvider({ locale, children }: { locale: AppLocale; children: ReactNode }) {
	const value = useMemo<I18nContextValue>(
		() => ({ locale, t: createTranslator(locale), format: createFormatters(locale) }),
		[locale],
	);
	return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Read the active locale and its translator. Outside a provider (for
 * example isolated English render tests) this safely returns English. */
export function useI18n(): I18nContextValue {
	return useContext(I18nContext);
}
