import { DEFAULT_APP_LOCALE, isAppLocale, type AppLocale } from "../../lib/i18n/index.ts";
import { readSettings } from "../store/settings.ts";

/**
 * The interface language for this request, read before first paint. An
 * unreadable/missing record or an invalid stored value safely yields English;
 * reading never rewrites the settings file.
 */
export function readLocaleBoot(): AppLocale {
	const value = readSettings()?.general?.uiLanguage;
	return isAppLocale(value) ? value : DEFAULT_APP_LOCALE;
}
