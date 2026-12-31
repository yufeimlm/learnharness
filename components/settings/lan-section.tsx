"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";

interface LanStatusResponse {
	enabled: boolean;
	port: number;
	localUrl: string;
	urls: string[];
	pairing: { code: string; expiresAt: number };
}

function formatCode(code: string): string {
	return code.length === 8 ? `${code.slice(0, 4)} ${code.slice(4)}` : code;
}

export function LanSection() {
	const { t, locale } = useI18n();
	const [status, setStatus] = useState<LanStatusResponse | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [confirmRevoke, setConfirmRevoke] = useState(false);
	const mounted = useRef(true);
	const load = useCallback(async () => {
		try {
			const response = await fetch("/api/lan/status", { cache: "no-store" });
			const body = await response.json() as LanStatusResponse & { error?: string };
			if (!response.ok) throw new Error(body.error || String(response.status));
			if (mounted.current) { setStatus(body); setError(null); }
		} catch (cause) {
			if (mounted.current) setError(cause instanceof Error ? cause.message : t("settings.lan.loadFailed"));
		}
	}, [t]);
	useEffect(() => {
		mounted.current = true;
		void load();
		return () => { mounted.current = false; };
	}, [load]);
	async function mutate(path: string, method: "POST" = "POST") {
		if (busy) return;
		setBusy(true); setError(null); setConfirmRevoke(false);
		try {
			const response = await fetch(path, { method, cache: "no-store" });
			const body = await response.json() as LanStatusResponse & { error?: string };
			if (!response.ok) throw new Error(body.error || String(response.status));
			if (mounted.current) setStatus(body);
		} catch (cause) {
			if (mounted.current) setError(cause instanceof Error ? cause.message : t("settings.lan.actionFailed"));
		} finally {
			if (mounted.current) setBusy(false);
		}
	}
	if (!status && !error) return <p className="px-1 text-xs text-muted-foreground">{t("common.loading")}</p>;
	return <div className="flex flex-col gap-4 text-sm">
		{status && !status.enabled ? <p data-testid="lan-disabled" className="text-xs leading-relaxed text-muted-foreground">{t("settings.lan.disabled")}</p> : status && <>
			<div>
				<p className="mb-1 text-xs font-medium text-muted-foreground">{t("settings.lan.addressLabel")}</p>
				<div className="flex flex-col gap-1" data-testid="lan-urls">
					{(status.urls.length ? status.urls : [status.localUrl]).map(url => <code key={url} className="w-fit select-all rounded-sm border border-border px-2 py-1 text-xs">{url}</code>)}
				</div>
				{!status.urls.length && <p className="mt-1 text-xs text-muted-foreground">{t("settings.lan.noLanAddress")}</p>}
			</div>
			<div>
				<p className="mb-1 text-xs font-medium text-muted-foreground">{t("settings.lan.codeLabel")}</p>
				<div className="flex flex-wrap items-center gap-2">
					<code data-testid="lan-pairing-code" className="rounded-md border border-border px-3 py-1.5 text-lg tracking-[0.18em]">{formatCode(status.pairing.code)}</code>
					<button type="button" disabled={busy} onClick={() => void mutate("/api/lan/pairing/rotate")} className="rounded-sm border border-border px-2 py-1 text-xs hover:border-muted-foreground disabled:opacity-40">{t("settings.lan.refreshCode")}</button>
				</div>
				<p className="mt-1 text-xs text-muted-foreground">{t("settings.lan.expires", { time: new Date(status.pairing.expiresAt).toLocaleTimeString(locale) })}</p>
			</div>
			<ol className="list-decimal space-y-1 pl-5 text-xs leading-relaxed text-muted-foreground">
				<li>{t("settings.lan.stepInstall")}</li>
				<li>{t("settings.lan.stepPair")}</li>
				<li>{t("settings.lan.stepSameNetwork")}</li>
			</ol>
			<p className="text-xs leading-relaxed text-muted-foreground">{t("settings.lan.syncNote")}</p>
			<p className="text-xs leading-relaxed text-muted-foreground">{t("settings.lan.securityNote")}</p>
			<div className="flex flex-wrap items-center gap-2">
				<button type="button" disabled={busy} onClick={() => confirmRevoke ? void mutate("/api/lan/revoke") : setConfirmRevoke(true)} className="rounded-sm border border-border px-2 py-1 text-xs hover:border-muted-foreground disabled:opacity-40" data-testid="lan-revoke">
					{confirmRevoke ? t("settings.lan.revokeConfirm") : t("settings.lan.revoke")}
				</button>
				{confirmRevoke && <button type="button" disabled={busy} onClick={() => setConfirmRevoke(false)} className="text-xs text-muted-foreground underline">{t("common.cancel")}</button>}
			</div>
		</>}
		{error && <p role="alert" className="break-words text-xs text-destructive" data-testid="lan-error">{error}</p>}
	</div>;
}
