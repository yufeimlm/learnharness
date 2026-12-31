"use client";

import type { ComponentProps } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/provider";

/** Host-owned dismissal affordance. Placement and close policy belong to
 * the containing surface, not to this control. */
export function HostCloseButton({ className, "aria-label": label, ...props }: Omit<ComponentProps<"button">, "children" | "type">) {
	const { t } = useI18n();
	const accessibleLabel = label ?? t("common.close");
	return <Button {...props} type="button" variant="ghost" size="icon-xs" aria-label={accessibleLabel}
		className={cn("lh-no-drag", className)}><X aria-hidden="true" /></Button>;
}
