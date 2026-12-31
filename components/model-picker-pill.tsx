"use client";

import type { ComponentProps } from "react";
import type { Translate } from "@/lib/i18n";
import { THINKING_LABEL } from "@/components/thinking-default";

/** Display-only labels for API thinking levels. The underlying level value is
 *  never translated. */
export function thinkingLevelLabel(level: string | undefined, t: Translate): string {
	if (level === undefined) return "—";
	switch (level) {
		case "off": return t("chat.thinking.off");
		case "minimal": return t("chat.thinking.minimal");
		case "low": return t("chat.thinking.low");
		case "medium": return t("chat.thinking.medium");
		case "high": return t("chat.thinking.high");
		case "xhigh": return t("chat.thinking.xhigh");
		case "max": return t("chat.thinking.max");
		default: return THINKING_LABEL[level] ?? level;
	}
}

/** The core and controlled plugin pickers share the very same trigger renderer. */
export function ModelPickerPill({ children, ...props }: ComponentProps<"button">) {
	return <button type="button" {...props}
		className="flex items-center gap-1.5 rounded-full border bg-card/85 px-2.5 py-1 font-ui text-xs shadow-lg backdrop-blur transition-colors hover:border-border hover:bg-muted">
		<span className="text-card-foreground">{children}</span>
		<span aria-hidden className="text-xs text-muted-foreground">▾</span>
	</button>;
}
