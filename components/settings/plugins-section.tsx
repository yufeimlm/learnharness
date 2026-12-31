"use client";

import { useState } from "react";
import { ChevronRight, ExternalLink, FolderOpen, RefreshCw, Shield } from "lucide-react";
import type { Translate } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { usePlugins } from "@/components/plugins";
import { PluginIdentityIcon } from "@/components/plugin-icon";
import type { FrontendPlugin } from "@/components/plugin-manager";
import { Button } from "@/components/ui/button";
import { SettingsRow, SettingsSection } from "./controls";
import { PluginEnableControls } from "./plugin-enable-controls";
import { CatalogOperationStatus, CommunityPluginBrowser } from "./community-plugin-browser";
import { communitySource } from "@/src/core";

export const PLUGIN_TRUST_WARNING = "Community plugins run unreviewed third-party code. They are not sandboxed and can read or change local files, including your chats and credentials, and make network requests.";

function versionLabel(version: string | null | undefined, t: Translate): string {
	return version ? t("settingsMore.plugins.version", { version }) : t("settingsMore.plugins.versionUnknown");
}

function templateParts(template: string, placeholder: string): [string, string] {
	const token = `{${placeholder}}`;
	const index = template.indexOf(token);
	return index < 0 ? [template, ""] : [template.slice(0, index), template.slice(index + token.length)];
}

function InlineCode({ template, code }: { template: string; code: string }) {
	const [before, after] = templateParts(template, "path");
	return <>{before}<code>{code}</code>{after}</>;
}

export function PluginsSection({ onOpenSettings, origin = "community" }: { onOpenSettings?: (pluginId: string) => void; origin?: "core" | "community" }) {
	const { t } = useI18n();
	const { manager, snapshot } = usePlugins();
	const core = origin === "core";
	const allowed = snapshot.communityEnabled === true;
	const modeBusy = snapshot.loading || snapshot.communityChanging || (!allowed && (snapshot.refreshing || snapshot.plugins.some(plugin => plugin.busy)));
	const plugins = snapshot.plugins.filter(plugin => plugin.info.origin === origin);
	const installed = snapshot.loading ? <p role="status" className="text-xs text-muted-foreground">{t("settingsMore.plugins.loading")}</p>
		: plugins.length === 0 ? <p className="text-xs text-muted-foreground">{core ? t("settingsMore.plugins.noCore") : t("settingsMore.plugins.noInstalled")}</p>
			: plugins.map(plugin => <PluginRow key={plugin.info.id} plugin={plugin} onSettings={() => onOpenSettings?.(plugin.info.id)} />);
	return <SettingsSection title={core ? t("settingsMore.plugins.coreTitle") : t("settingsMore.plugins.communityTitle")} testid={core ? "section-core-plugins" : "section-plugins"}>
		{snapshot.error && snapshot.error !== snapshot.communityModeError && <p role="alert" className="text-xs text-destructive">{snapshot.error}</p>}
		{core ? installed : <div className="flex flex-col gap-3 [&>*:not(:last-child)]:border-b [&>*:not(:last-child)]:border-border/60 [&>*:not(:last-child)]:pb-4">
			<div>
				<div className={allowed ? undefined : "rounded-lg border border-border bg-muted/25 p-4"}>
					<PluginSettingsAction
						label={<span className="flex items-center gap-2">{!allowed && <Shield aria-hidden="true" className="size-4 text-muted-foreground" />}{t("settingsMore.plugins.restrictedTitle")}</span>}
						hint={allowed ? t("settingsMore.plugins.restrictedHintOn") : t("settingsMore.plugins.restrictedHintOff")}>
						<Button variant={allowed ? "outline" : "default"} type="button" disabled={!manager || modeBusy} onClick={() => void manager?.setCommunityEnabled(!allowed)}>
							{allowed ? t("settingsMore.plugins.enterRestricted") : t("settingsMore.plugins.exitRestricted")}
						</Button>
					</PluginSettingsAction>
					{!allowed && <div className="mt-3 space-y-1 border-t border-border/60 pt-3 font-prose text-sm leading-relaxed text-muted-foreground">
						<p>{t("settingsMore.plugins.trustWarning")}</p>
						<p>{t("settingsMore.plugins.exitRestrictedResume")}</p>
					</div>}
				</div>
				{snapshot.communityModeError && <div role="alert" className="mt-2 space-y-2 text-xs text-destructive"><p>{snapshot.communityModeError}</p><Button variant="outline" size="sm" disabled={!manager || snapshot.communityChanging} onClick={() => void manager?.setCommunityEnabled(false)}>{t("settingsMore.plugins.retryRestrictedSave")}</Button></div>}
				{(!allowed || snapshot.communityChanging) && snapshot.catalogOperation?.phase !== "success" && <CatalogOperationStatus operation={snapshot.catalogOperation} />}
			</div>
			{allowed && !snapshot.communityChanging && <BrowseControl onOpenSettings={onOpenSettings} />}
			<div className="space-y-3" data-testid="plugin-authoring-help">
				<h3 className="text-xs uppercase tracking-widest text-muted-foreground">{t("settingsMore.plugins.buildPlugin")}</h3>
				<PluginSettingsAction label={t("settingsMore.plugins.authoringSkill")} hint={t("settingsMore.plugins.authoringSkillHint")}>
					<Button variant="outline" size="sm" asChild><a href="/plugin-authoring/learnharness-plugins.zip" download={`learnharness-plugins-${process.env.LH_VERSION ?? "authoring"}.zip`} data-testid="download-plugin-authoring">{t("settingsMore.plugins.downloadAuthoringSkill")}</a></Button>
				</PluginSettingsAction>
				{allowed && <details data-testid="plugin-install-help" className="group font-prose text-sm text-muted-foreground">
					<summary className="flex w-fit cursor-pointer list-none items-center gap-1 hover:text-foreground [&::-webkit-details-marker]:hidden"><ChevronRight aria-hidden="true" className="size-3 transition-transform group-open:rotate-90" /> {t("settingsMore.plugins.manualInstall")}</summary>
					<ol className="mt-2 list-decimal space-y-2 pl-5">
						<li><InlineCode template={t("settingsMore.plugins.manualStep1")} code="plugins/" /></li>
						<li><InlineCode template={t("settingsMore.plugins.manualStep2")} code="dist/manifest.json" /></li>
						<li>{t("settingsMore.plugins.manualStep3")}</li>
						<li><InlineCode template={t("settingsMore.plugins.manualStep4")} code="data/" /></li>
					</ol>
				</details>}
			</div>
			{allowed && !snapshot.communityChanging && <InstalledCommunityPlugins>{installed}</InstalledCommunityPlugins>}
		</div>}
	</SettingsSection>;
}

function PluginSettingsAction({ label, hint, children }: { label: React.ReactNode; hint: string; children: React.ReactNode }) {
	return <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
		<div className="min-w-0 font-prose">
			<div className="text-base font-semibold">{label}</div>
			<p className="text-sm text-muted-foreground">{hint}</p>
		</div>
		{children}
	</div>;
}

function InstalledCommunityPlugins({ children }: { children: React.ReactNode }) {
	const { t } = useI18n();
	const { manager, snapshot } = usePlugins();
	const openFolder = window.lh?.openPluginsFolder;
	const [folderError, setFolderError] = useState(false);
	return <div className="space-y-3" data-testid="group-installed-plugins">
		<div className="flex items-center justify-between gap-2">
			<h3 className="text-xs uppercase tracking-widest text-muted-foreground">{t("settingsMore.plugins.installedPlugins")}</h3>
			<div className="flex items-center gap-1">
				<Button variant="ghost" size="icon-sm" aria-label={t("settingsMore.plugins.refreshPlugins")} title={t("settingsMore.plugins.refreshPlugins")} aria-busy={snapshot.refreshing}
					disabled={!manager || snapshot.refreshing || snapshot.plugins.some(plugin => plugin.busy)} onClick={() => void manager?.refresh()}>
					<RefreshCw aria-hidden="true" className={snapshot.refreshing ? "animate-spin" : undefined} />
				</Button>
				{openFolder && <Button variant="ghost" size="icon-sm" aria-label={t("settingsMore.plugins.openFolder")} title={t("settingsMore.plugins.openFolder")} onClick={() => {
					setFolderError(false);
					void openFolder().catch(() => setFolderError(true));
				}}><FolderOpen aria-hidden="true" /></Button>}
			</div>
		</div>
		{folderError && <p role="alert" className="font-prose text-sm text-destructive">{t("settingsMore.plugins.openFolderFailed")}</p>}
		{snapshot.conflicts.map(conflict => <p role="alert" key={conflict.id} className="break-words font-prose text-sm text-destructive">{conflict.error}</p>)}
		{children}
	</div>;
}

// Off removes this subtree, including the open intent, even when the change
// originated in another window. Operation status lives in the window manager.
function BrowseControl({ onOpenSettings }: { onOpenSettings?: (pluginId: string) => void }) {
	const { t } = useI18n();
	const { manager, snapshot } = usePlugins();
	const [open, setOpen] = useState(false);
	return <div className="space-y-3">
		<PluginSettingsAction label={t("settingsMore.plugins.communityCatalog")} hint={t("settingsMore.plugins.communityCatalogHint")}>
			<Button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>{t("settingsMore.plugins.browse")}</Button>
		</PluginSettingsAction>
		{open ? <CommunityPluginBrowser onClose={() => setOpen(false)} operation={snapshot.catalogOperation} onInstall={offer => void manager?.installFromCatalog(offer)} onUninstall={plugin => void manager?.uninstallFromCatalog(plugin.info)} onOpenSettings={id => { setOpen(false); onOpenSettings?.(id); }} />
			: <CatalogOperationStatus operation={snapshot.catalogOperation} />}
	</div>;
}

function PluginRow({ plugin, onSettings }: { plugin: FrontendPlugin; onSettings: () => void }) {
	const { t } = useI18n();
	const { info } = plugin;
	const { manager, snapshot } = usePlugins();
	const name = info.manifest?.name ?? info.id;
	const nameWithIcon = <span className="inline-flex min-w-0 items-center gap-2"><PluginIdentityIcon info={info} className="size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 break-words">{name}</span></span>;
	const community = info.origin === "community";
	const status = plugin.busy ? t("common.saving") : plugin.phase === "loading" ? t("common.loading") : undefined;
	const controls = <div className="flex shrink-0 items-center gap-2">
		{community && info.repository && <Button asChild variant="ghost" size="icon-sm">
			<a href={communitySource(info.repository)} target="_blank" rel="noreferrer" aria-label={t("settingsMore.plugins.catalogSourceAria", { name, repository: info.repository })} title={info.repository}><ExternalLink aria-hidden="true" /></a>
		</Button>}
		{community && info.repository && <Button variant="outline" size="sm" aria-label={t("settingsMore.plugins.uninstallNamed", { name })} title={info.enabled ? t("settingsMore.plugins.disableBeforeUninstall") : t("settingsMore.plugins.uninstallKeepData")} disabled={!manager || !snapshot.catalogUninstallableIds?.includes(info.id) || snapshot.catalogOperation?.phase === "pending" || plugin.busy} onClick={() => void manager?.uninstallFromCatalog(info)}>{t("settingsMore.plugins.uninstall")}</Button>}
		<PluginEnableControls plugin={plugin} onSettings={onSettings} settingsWhenDisabled />
	</div>;
	const description = info.manifest?.description;
	return <div className="border-t border-border/60 pt-3" data-testid={`plugin-${info.id}`}>
		{community ? <div className="flex items-start justify-between gap-4">
			<div className="min-w-0 font-prose">
				<div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 break-words" data-testid="community-plugin-metadata">
					<span className="min-w-0 text-base font-semibold">{nameWithIcon}</span>
					<span className="text-sm text-muted-foreground">{versionLabel(info.manifest?.version, t)}</span>
					{info.manifest?.author && <span className="text-sm text-muted-foreground">{info.manifest.author}</span>}
				</div>
				{description && <p className="mt-0.5 break-words text-sm text-muted-foreground">{description}</p>}
				{status && <p role="status" className="text-sm text-muted-foreground">{status}</p>}
			</div>
			{controls}
		</div> : <>
			<SettingsRow label={nameWithIcon} hint={plugin.busy ? t("common.saving") : plugin.error ? t("settingsMore.plugins.error") : status ?? (info.enabled ? t("settingsMore.plugins.enabled") : t("settingsMore.plugins.disabled"))}>{controls}</SettingsRow>
			{description && <p className="mt-1 font-prose text-sm text-muted-foreground">{description}</p>}
		</>}
		{plugin.error && <p role="alert" className="mt-2 break-words text-xs text-destructive">{plugin.error}</p>}
	</div>;
}
