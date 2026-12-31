"use client";

import type { CacheRetention } from "@earendil-works/pi-ai";
import { createTranslator, type MessageKey, type Translate } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";

const translateEnglish = createTranslator("en");
const OPTIONS: readonly {
	value: CacheRetention | undefined;
	compactKey: MessageKey;
	labelKey: MessageKey;
	descriptionKey: MessageKey;
}[] = [
	{ value: undefined, compactKey: "settings.cache.compact.default", labelKey: "settings.cache.option.default.label", descriptionKey: "settings.cache.option.default.description" },
	{ value: "none", compactKey: "settings.cache.compact.none", labelKey: "settings.cache.option.none.label", descriptionKey: "settings.cache.option.none.description" },
	{ value: "short", compactKey: "settings.cache.compact.short", labelKey: "settings.cache.option.short.label", descriptionKey: "settings.cache.option.short.description" },
	{ value: "long", compactKey: "settings.cache.compact.long", labelKey: "settings.cache.option.long.label", descriptionKey: "settings.cache.option.long.description" },
];

export function cacheRetentionLabel(value: CacheRetention | undefined, t: Translate = translateEnglish): string {
	const option = OPTIONS.find((candidate) => candidate.value === value)!;
	return t("settings.cache.trigger", { mode: t(option.compactKey) });
}

export function CacheRetentionMenu({ value, onPick }: {
	value: CacheRetention | undefined;
	onPick: (value: CacheRetention | undefined) => void;
}) {
	const { t } = useI18n();
	return <>
		<div className="border-b border-border px-2 pb-2">
			<p className="text-card-foreground">{t("settings.cache.heading")}</p>
			<p className="mt-1 text-muted-foreground">{t("settings.cache.intro")}</p>
		</div>
		{OPTIONS.map((option) => <button
			key={option.value ?? "default"}
			type="button"
			data-testid={`cache-retention-option-${option.value ?? "default"}`}
			aria-pressed={value === option.value}
			onClick={() => onPick(option.value)}
			className={`rounded-lg px-2 py-2 text-left transition-colors hover:bg-muted ${value === option.value ? "bg-muted/60" : ""}`}
		>
			<span className="flex justify-between gap-2 text-card-foreground"><span>{t(option.labelKey)}</span>{value === option.value && <span aria-hidden>✓</span>}</span>
			<span className="mt-1 block text-muted-foreground">{t(option.descriptionKey)}</span>
		</button>)}
	</>;
}
