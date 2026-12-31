"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Download, PanelRightClose, Search, X } from "lucide-react";
import type { Translate } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { formatApiError } from "@/lib/api-errors";
import { PluginIcon } from "@/components/plugin-icon";
import { HostDialog } from "@/components/host-dialog";
import type { CatalogOperation, FrontendPlugin } from "@/components/plugin-manager";
import { usePlugins } from "@/components/plugins";
import { CatalogReadmeMarkdown } from "@/components/passive-markdown";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { COMMUNITY_CREDIT_URL, COMMUNITY_SECURITY_URL, communityListingReport, communityReadmeBase, communityReadmeImagePath, communitySource, type CommunityOffer, type CommunityReadme } from "@/src/core";
import { ThinSelect } from "./controls";
import { PluginEnableControls } from "./plugin-enable-controls";

type CatalogSort = "name" | "downloads";
const DEFAULT_CATALOG_SORT: CatalogSort = "downloads";

function CatalogDownloads({ count, descriptionId }: { count: number | undefined; descriptionId?: string }) {
	const { t, format } = useI18n();
	if (count === undefined) return null;
	const formattedCount = format.number(count);
	const label = t(count === 1 ? "settingsMore.catalog.downloadsOne" : "settingsMore.catalog.downloadsOther", { count: formattedCount });
	return <span className="inline-flex w-fit items-center text-xs text-muted-foreground">
		<span aria-hidden="true" className="inline-flex items-center gap-1" title={label}>
			<Download aria-hidden="true" focusable="false" className="size-[1em] shrink-0" />
			<span>{formattedCount}</span>
		</span>
		<span id={descriptionId} aria-hidden={descriptionId ? true : undefined} className="sr-only">{label}</span>
	</span>;
}

function compareOffers({ listing: a }: CommunityOffer, { listing: b }: CommunityOffer, sort: CatalogSort) {
	if (sort === "downloads" && a.downloadCount !== b.downloadCount) {
		if (a.downloadCount === undefined) return 1;
		if (b.downloadCount === undefined) return -1;
		return b.downloadCount - a.downloadCount;
	}
	return a.name.localeCompare(b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export const pluginLinkClass = "underline underline-offset-2 hover:text-foreground";
const scrollPadding = { paddingRight: "max(0px, calc(1.25rem - var(--lh-scrollbar-width, 0px)))" };

function catalogActionLabel(action: string, t: Translate): string {
	if (action === "Install") return t("settingsMore.catalog.install");
	if (action === "Update") return t("settingsMore.catalog.update");
	return action;
}

function catalogOperationMessage(message: string, t: Translate): string {
	if (message.startsWith("Installing ") && message.endsWith("…")) {
		return t("settingsMore.catalog.operation.installingNamed", { name: message.slice("Installing ".length, -1) });
	}
	if (message.startsWith("Updating ") && message.endsWith("…")) {
		return t("settingsMore.catalog.operation.updatingNamed", { name: message.slice("Updating ".length, -1) });
	}
	if (message.startsWith("Uninstalling ") && message.endsWith("…")) {
		return t("settingsMore.catalog.operation.uninstallingNamed", { name: message.slice("Uninstalling ".length, -1) });
	}
	const installedSuffix = " was installed and is off. Enable it from Installed if you trust it.";
	if (message.endsWith(installedSuffix)) {
		return t("settingsMore.catalog.operation.installedOff", { name: message.slice(0, -installedSuffix.length) });
	}
	const updatedSuffix = " was updated and is off. Restart LearnHarness before enabling it.";
	if (message.endsWith(updatedSuffix)) {
		return t("settingsMore.catalog.operation.updatedOff", { name: message.slice(0, -updatedSuffix.length) });
	}
	const uninstalledSuffix = " was uninstalled. Its saved data was kept.";
	if (message.endsWith(uninstalledSuffix)) {
		return t("settingsMore.catalog.operation.uninstalledKept", { name: message.slice(0, -uninstalledSuffix.length) });
	}
	const installError = /^Could not install (.+?): ([\s\S]*)$/.exec(message);
	if (installError) return t("settingsMore.catalog.operation.couldNotInstall", { name: installError[1] ?? "", reason: installError[2] ?? "" });
	const updateError = /^Could not update (.+?): ([\s\S]*)$/.exec(message);
	if (updateError) return t("settingsMore.catalog.operation.couldNotUpdate", { name: updateError[1] ?? "", reason: updateError[2] ?? "" });
	const uninstallError = /^Could not uninstall (.+?): ([\s\S]*)$/.exec(message);
	if (uninstallError) return t("settingsMore.catalog.operation.couldNotUninstall", { name: uninstallError[1] ?? "", reason: uninstallError[2] ?? "" });
	return message;
}

function templateParts(template: string, placeholder: string): [string, string] {
	const token = `{${placeholder}}`;
	const index = template.indexOf(token);
	return index < 0 ? [template, ""] : [template.slice(0, index), template.slice(index + token.length)];
}

// Classic scrollbars consume layout width; overlay scrollbars consume none.
// Keep both inside the existing right padding, without narrowing the cards
// or shifting the content when a filter adds/removes the scrollbar.
function useScrollbarPadding<T extends HTMLElement>() {
	const ref = useRef<T | null>(null);
	const attach = useCallback((element: T | null) => {
		ref.current = element;
		if (!element || typeof ResizeObserver === "undefined") return;
		const measure = () => {
			// Neither catalog scroller has a horizontal border.
			const width = Math.max(0, element.offsetWidth - element.clientWidth);
			const value = `${width}px`;
			if (element.style.getPropertyValue("--lh-scrollbar-width") !== value) element.style.setProperty("--lh-scrollbar-width", value);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => { observer.disconnect(); ref.current = null; };
	}, []);
	return [attach, ref] as const;
}
export function CatalogOperationStatus({ operation }: { operation?: CatalogOperation }) {
	const { t } = useI18n();
	return operation && operation.phase !== "success" && <p role={operation.phase === "error" ? "alert" : "status"} className={operation.phase === "error" ? "font-prose text-sm text-destructive" : "font-prose text-sm text-muted-foreground"}>{catalogOperationMessage(operation.message, t)}</p>;
}

export function CommunityPluginBrowser({ onClose, onInstall, onUninstall, onOpenSettings, operation }: { onClose: () => void; onInstall: (offer: CommunityOffer) => void; onUninstall: (plugin: FrontendPlugin) => void; onOpenSettings: (id: string) => void; operation?: CatalogOperation }) {
	const { t, locale } = useI18n();
	const { snapshot } = usePlugins();
	const [catalog, setCatalog] = useState<{ offers: CommunityOffer[]; completed?: CatalogOperation; revision: string } | null>(null);
	const [query, setQuery] = useState("");
	const [sort, setSort] = useState<CatalogSort>(DEFAULT_CATALOG_SORT);
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [problem, setProblem] = useState<string | null>(null);
	const [attempt, retry] = useState(0);
	const title = useId();
	const detailId = useId();
	const searchRef = useRef<HTMLInputElement>(null);
	const selectedCardRef = useRef<HTMLButtonElement>(null);
	const [listRef] = useScrollbarPadding<HTMLDivElement>();
	const [detailScrollRef, detailRef] = useScrollbarPadding<HTMLElement>();
	const completed = operation?.phase === "success" ? operation : undefined;
	// Enable/disable is now reachable in Browse itself. Refresh the server's
	// offer decisions when local package eligibility changes.
	const revision = JSON.stringify(snapshot.plugins.filter(plugin => plugin.info.origin === "community").map(({ info, busy }) => [info.id, info.revision, info.enabled, info.status, info.restartRequired, info.repository, busy]));
	useEffect(() => {
		const load = new AbortController();
		void fetch("/api/plugin-catalog", { signal: load.signal }).then(async response => {
			const body = await response.json().catch(() => null);
			if (!response.ok) {
				if (!load.signal.aborted) setProblem(formatApiError({
					locale, t, body, status: response.status,
					fallbackKey: "errors.fallback.catalogLoad",
					legacyFallbackKey: "settingsMore.catalog.requestFailed",
				}));
				return;
			}
			if (!load.signal.aborted) { setProblem(null); setCatalog({ offers: body.offers, completed, revision }); }
		}).catch(error => {
			if (!load.signal.aborted) setProblem(error instanceof TypeError || error instanceof SyntaxError ? t("settingsMore.catalog.requestFailed") : error instanceof Error ? error.message : t("settingsMore.catalog.requestFailed"));
		});
		return () => load.abort();
	}, [attempt, completed, revision, t, locale]);
	const match = query.trim().toLocaleLowerCase();
	const visible = catalog?.offers.filter(({ listing }) => [listing.name, listing.author, listing.description, listing.id].some(value => value.toLocaleLowerCase().includes(match)))
		.sort((a, b) => compareOffers(a, b, sort));
	const selected = catalog?.offers.find(offer => offer.listing.id === selectedId);
	const installed = selected && snapshot.plugins.find(plugin => plugin.info.origin === "community" && plugin.info.id === selected.listing.id);
	function back() {
		(selectedCardRef.current ?? searchRef.current)?.focus();
		setSelectedId(null);
	}
	return <HostDialog open aria-labelledby={title} onClose={() => { onClose(); return "closed"; }}
		backdropProps={{ className: "fixed inset-0 flex items-center justify-center bg-background/80" }}
		frame={<div data-testid="community-plugin-browser" className="settings-dialog-pop relative mx-4 flex h-[768px] max-h-[85vh] w-[1280px] max-w-[95vw] flex-col overflow-hidden rounded-md border border-border bg-card shadow-xl md:flex-row" />}>
		<h2 id={title} className="sr-only">{t("settingsMore.catalog.browseTitle")}</h2>
		<div className={cn("@container/catalog-list flex min-h-0 min-w-0 flex-col", selected ? "max-h-[40%] md:max-h-none md:w-1/4 md:min-w-52 md:shrink-0 md:border-r border-border" : "flex-1")}>
			<div className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b border-border px-5 py-3 @xs/catalog-list:h-14 @xs/catalog-list:grid-cols-[minmax(0,1fr)_auto_auto] @xs/catalog-list:py-0" data-testid="community-plugin-list-header">
				<div className="relative min-w-0">
					<Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
					<input ref={searchRef} type="search" aria-label={t("settingsMore.catalog.searchAria")} placeholder={t("settingsMore.catalog.searchPlaceholder")} spellCheck={false} value={query} onChange={event => setQuery(event.target.value)}
						className="h-8 w-full rounded-lg border border-border bg-background pr-2 pl-8 text-xs outline-none placeholder:text-muted-foreground focus:border-ring" />
				</div>
				<ThinSelect ariaLabel={t("settingsMore.catalog.sortAria")} value={sort} options={[{ value: "name", label: t("settingsMore.catalog.sortAZ") }, { value: "downloads", label: t("settingsMore.catalog.sortDownloads") }]} onChange={setSort}
					className="order-last col-span-2 @xs/catalog-list:order-none @xs/catalog-list:col-span-1" />
				{selected ? <Button type="button" variant="ghost" size="icon-xs" aria-label={t("settingsMore.catalog.backToCatalog")} title={t("settingsMore.catalog.backToCatalog")} className="size-7 shrink-0 rounded-sm text-muted-foreground hover:text-foreground" onClick={back}><PanelRightClose aria-hidden="true" className="size-4" /></Button> : <CloseBrowse onClose={onClose} />}
			</div>
			<div ref={listRef} style={scrollPadding} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-4" data-testid="community-plugin-list">
				{problem && <div role="alert" className="space-y-2 text-sm text-destructive"><p>{problem}</p><Button type="button" variant="outline" size="sm" onClick={() => { setProblem(null); setCatalog(null); retry(n => n + 1); }}>{t("settingsMore.catalog.refreshBrowse")}</Button></div>}
				{!selected && <CatalogOperationStatus operation={operation} />}
				{!catalog && !problem && <p role="status" className="text-sm text-muted-foreground">{t("settingsMore.catalog.loading")}</p>}
				{visible?.length === 0 && <p role="status" className="text-sm text-muted-foreground">{t("settingsMore.catalog.noMatch")}</p>}
				<div className={cn("grid shrink-0 gap-3", !selected && "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4")}>
					{visible?.map(({ listing, release }) => {
						const active = selected?.listing.id === listing.id;
						const countId = listing.downloadCount === undefined ? undefined : `${title}-downloads-${listing.id}`;
						return <button key={listing.id} type="button" ref={active ? selectedCardRef : undefined} aria-label={t("settingsMore.catalog.openNamed", { name: listing.name })} aria-describedby={countId} aria-current={active ? "true" : undefined} aria-controls={active ? detailId : undefined}
							className={cn("flex min-w-0 cursor-pointer flex-col gap-2 rounded-md border p-3 text-left text-sm transition-colors hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-ring", active ? "border-ring bg-accent/50" : "border-border")}
							onClick={() => { setSelectedId(listing.id); if (detailRef.current) detailRef.current.scrollTop = 0; }}>
							<span className="min-w-0">
								<span className="flex items-start gap-2">
									{/* Center the icon on the first leading-5 line, even when the name wraps. */}
									<PluginIcon name={release?.icon} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
									<span className="min-w-0 break-words leading-5 font-semibold">{listing.name}</span>
								</span>
								<span className="block break-words text-xs leading-4 text-muted-foreground">{listing.author}</span>
							</span>
							<CatalogDownloads count={listing.downloadCount} descriptionId={countId} />
							<span className="line-clamp-3 break-words font-prose text-muted-foreground">{listing.description}</span>
						</button>;
					})}
				</div>
				<p className="mt-auto shrink-0 text-xs text-muted-foreground" data-testid="community-plugin-credit">{
					(() => {
						const [before, after] = templateParts(t("settingsMore.catalog.credit"), "link");
						return <>{before}<a className={pluginLinkClass} href={COMMUNITY_CREDIT_URL} target="_blank" rel="noreferrer">{t("settingsMore.catalog.creditLink")}</a>{after}</>;
					})()
				}</p>
			</div>
		</div>
		{selected && <section id={detailId} aria-label={t("settingsMore.catalog.detailsFor", { name: selected.listing.name })} data-testid="community-plugin-details" className="flex min-h-0 min-w-0 flex-1 flex-col border-t border-border md:border-t-0">
			<div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border px-5" data-testid="community-plugin-detail-header">
				<h3 className="min-w-0 truncate font-title text-2xl tracking-tight" title={selected.listing.name}>{selected.listing.name}</h3>
				<CloseBrowse onClose={onClose} />
			</div>
			<div ref={detailScrollRef} style={scrollPadding} className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto p-5" data-testid="community-plugin-detail-scroll">
				<PluginDetails offer={selected} plugin={installed} operation={operation} actionCurrent={catalog?.revision === revision && (catalog?.completed === completed || completed?.id !== selected.listing.id)} onInstall={onInstall} onUninstall={onUninstall} onOpenSettings={onOpenSettings} />
			</div>
		</section>}
	</HostDialog>;
}

function CloseBrowse({ onClose }: { onClose: () => void }) {
	const { t } = useI18n();
	return <Button type="button" size="icon-xs" variant="ghost" aria-label={t("settingsMore.catalog.closeBrowse")} title={t("common.close")} className="size-7 shrink-0 rounded-sm text-muted-foreground hover:text-foreground" onClick={onClose}><X aria-hidden="true" className="size-3.5" /></Button>;
}

function PluginDetails({ offer, plugin, operation, actionCurrent, onInstall, onUninstall, onOpenSettings }: { offer: CommunityOffer; plugin?: FrontendPlugin; operation?: CatalogOperation; actionCurrent: boolean; onInstall: (offer: CommunityOffer) => void; onUninstall: (plugin: FrontendPlugin) => void; onOpenSettings: (id: string) => void }) {
	const { t, format } = useI18n();
	const { listing, release, action, uninstallable } = offer;
	const { snapshot } = usePlugins();
	const source = communitySource(listing.repository);
	const busy = operation?.phase === "pending";
	const actionLabel = action ? catalogActionLabel(action, t) : "";
	const installedLabel = plugin
		? plugin.info.manifest
			? plugin.info.repository !== listing.repository
				? t("settingsMore.catalog.installedVersionOtherSource", { version: plugin.info.manifest.version })
				: t("settingsMore.catalog.installedVersion", { version: plugin.info.manifest.version })
			: plugin.info.repository !== listing.repository
				? t("settingsMore.catalog.installedOtherSource")
				: t("settingsMore.catalog.installed")
		: "";
	return <>
		<header className="space-y-3 border-b border-border pb-4">
			<div className="space-y-1">
				<p className="break-words text-sm text-muted-foreground">{listing.author}</p>
				<p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
					{release ? <><span>v{release.version}</span><time dateTime={release.publishedAt}>{format.dateTime(new Date(release.publishedAt), { dateStyle: "medium", timeZone: "UTC" })}</time></> : <span>{t("settingsMore.catalog.noCompatibleRelease")}</span>}
					<CatalogDownloads count={listing.downloadCount} />
				</p>
			</div>
			<p className="break-words font-prose text-base text-muted-foreground">{listing.description}</p>
			<div className="flex flex-wrap items-center gap-3">
				{action && actionCurrent && <Button type="button" aria-label={t("settingsMore.catalog.actionOnPlugin", { action: actionLabel, name: listing.name })} disabled={busy || plugin?.busy} onClick={() => onInstall(offer)}>{busy && operation.id === listing.id ? (action === "Update" ? t("settingsMore.catalog.updating") : t("settingsMore.catalog.installing")) : actionLabel}</Button>}
				{plugin?.info.repository === listing.repository && <Button type="button" variant="outline" aria-label={t("settingsMore.plugins.uninstallNamed", { name: listing.name })}
					title={plugin.info.enabled ? t("settingsMore.plugins.disableBeforeUninstall") : !uninstallable ? t("settingsMore.catalog.cannotUninstallFromCatalog") : t("settingsMore.plugins.uninstallKeepData")}
					disabled={!actionCurrent || !uninstallable || !snapshot.catalogUninstallableIds?.includes(listing.id) || busy || plugin.busy || plugin.info.enabled || plugin.info.status !== "disabled"}
					onClick={() => onUninstall(plugin)}>{t("settingsMore.plugins.uninstall")}</Button>}
				{plugin && <div className="flex flex-wrap items-center gap-2">
					<span className="font-prose text-sm text-muted-foreground">{installedLabel}</span>
					<span className="font-prose text-sm text-muted-foreground">{plugin.busy ? t("common.saving") : plugin.info.enabled ? t("settingsMore.plugins.enabled") : t("settingsMore.plugins.disabled")}</span>
					<PluginEnableControls plugin={plugin} onSettings={() => onOpenSettings(plugin.info.id)} />
				</div>}
			</div>
			<CatalogOperationStatus operation={operation} />
			{plugin?.error && <p role="alert" className="break-words font-prose text-sm text-destructive">{plugin.error}</p>}
			<div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
				<a className={pluginLinkClass} href={source} target="_blank" rel="noreferrer">{t("settingsMore.catalog.source")}</a>
				<a className={pluginLinkClass} href={`${source}/issues`} target="_blank" rel="noreferrer">{t("settingsMore.catalog.pluginBugs")}</a>
				<a className={pluginLinkClass} href={communityListingReport(listing)} target="_blank" rel="noreferrer">{t("settingsMore.catalog.listingProblem")}</a>
				<a className={pluginLinkClass} href={COMMUNITY_SECURITY_URL} target="_blank" rel="noreferrer">{t("settingsMore.catalog.reportSecurity")}</a>
			</div>
		</header>
		{release && <PluginReadme key={`${listing.id}/${listing.repository}/${release.sha256}/${release.readme?.commit ?? "snapshot"}/${release.readme?.path ?? ""}`} id={listing.id} sha256={release.sha256} />}
	</>;
}

function PluginReadme({ id, sha256 }: { id: string; sha256: string }) {
	const { t, locale } = useI18n();
	const [snapshot, setSnapshot] = useState<CommunityReadme | null>(null);
	const [problem, setProblem] = useState<string | null>(null);
	const [attempt, retry] = useState(0);
	useEffect(() => {
		const load = new AbortController();
		void fetch(`/api/plugin-catalog/${encodeURIComponent(id)}?sha256=${sha256}`, { signal: load.signal }).then(async response => {
			const body = await response.json().catch(() => null);
			if (!response.ok) {
				if (!load.signal.aborted) setProblem(formatApiError({
					locale, t, body, status: response.status,
					fallbackKey: "errors.fallback.catalogReadme",
					legacyFallbackKey: "settingsMore.catalog.readmeLoadFailed",
				}));
				return;
			}
			if (!load.signal.aborted) setSnapshot(body);
		}).catch(error => {
			if (!load.signal.aborted) setProblem(error instanceof TypeError || error instanceof SyntaxError ? t("settingsMore.catalog.readmeLoadFailed") : error instanceof Error ? error.message : t("settingsMore.catalog.readmeLoadFailed"));
		});
		return () => load.abort();
	}, [id, sha256, attempt, t, locale]);
	if (problem) return <div className="space-y-2"><p role="alert" className="text-sm text-muted-foreground">{problem}</p><Button variant="outline" size="sm" onClick={() => { setProblem(null); retry(n => n + 1); }}>{t("settingsMore.catalog.retryReadme")}</Button></div>;
	if (!snapshot) return <p role="status" className="text-sm text-muted-foreground">{t("settingsMore.catalog.loadingReadme")}</p>;
	if (snapshot.markdown === null) return <p className="text-sm text-muted-foreground">{t("settingsMore.catalog.noReadme")}</p>;
	const source = { commit: snapshot.commit, path: snapshot.path };
	const baseHref = communityReadmeBase(snapshot.repository, source);
	const pinnedGithub = snapshot.images !== undefined;
	return <div data-testid="community-plugin-readme" className="min-w-0 break-words space-y-4">
		<CatalogReadmeMarkdown markdown={snapshot.markdown} baseHref={baseHref} imageHref={value => {
			const path = communityReadmeImagePath(snapshot.repository, source, value);
			if (path && snapshot.images?.includes(path)) return `/api/plugin-catalog/${encodeURIComponent(id)}/image?${new URLSearchParams({ sha256, repository: snapshot.repository, commit: source.commit, readmePath: source.path, path })}`;
		}} />
		<p className="text-xs text-muted-foreground"><a className={pluginLinkClass} href={baseHref} target="_blank" rel="noreferrer">{t("settingsMore.catalog.readmeSource")}</a>{!pinnedGithub && <> · <a className={pluginLinkClass} href="https://learnharness.ai/community-plugins/README-LICENSES.txt" target="_blank" rel="noreferrer">{t("settingsMore.catalog.readmeLicenses")}</a></>}</p>
	</div>;
}
