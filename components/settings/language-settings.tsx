"use client";

import type { AppLocale } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { SettingsRow, SettingsSegmentedControl } from "./controls";

/** Interface language preference. The caller owns persistence and reload. */
export function LanguageSettings({
	value,
	busy = false,
	onChange,
}: {
	value: AppLocale;
	busy?: boolean;
	onChange: (next: AppLocale) => void;
}) {
	const { t } = useI18n();
	return (
		<SettingsRow
			label={t("common.interfaceLanguage")}
			hint={t("common.languageHint")}
			testid="row-ui-language"
		>
			<SettingsSegmentedControl<AppLocale>
				label={t("common.interfaceLanguage")}
				options={[
					{ value: "zh-CN", label: t("common.languageChinese") },
					{ value: "en", label: t("common.languageEnglish") },
				]}
				value={value}
				disabled={busy}
				testidPrefix="ui-language"
				onChange={onChange}
			/>
		</SettingsRow>
	);
}
