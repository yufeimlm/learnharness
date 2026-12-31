"use client";
/**
 * The Keyboard section (thin settings wave): view / rebind / reset over
 * core/keyboard.ts's registry. The overrides persist in localStorage
 * (lh:keymap, overrides-only, merged over DEFAULT_BINDINGS), and in a device
 * file on desktop (saved-shortcuts.ts). Rebinding is
 * INSTANT — the dispatcher reads the map per keydown, no reload.
 *
 * Rebind flow: click Rebind → the row listens for the next keydown
 * (capture phase, preventDefault — nothing types anywhere), eventBinding
 * normalizes it, saveOverrides persists. Escape cancels. displayOnly
 * actions (a surface owns those keys — the question dock's row machine)
 * are listed for reading but never rebindable.
 *
 * Plugin actions share this editor/store. Plugin assignments protect core
 * bindings, override competing plugin defaults, and refuse user collisions.
 * Existing core-to-core rebinding behavior is unchanged.
 */

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { MessageKey, Translate } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { useOptionalInteractionLayers } from "../interaction-layers";
import { isInteractionScopeEligible } from "../plugin-input-focus";
import {
	KEYBOARD_ACTIONS,
	eventBinding,
	formatBinding,
	loadOverrides,
	saveOverrides,
	type KeyAction,
	type KeymapAction,
	type KeymapOverrides,
	type KeyScope,
	type ResolvedPluginShortcut,
	isPluginShortcutBinding,
	resolvePluginShortcuts,
	effectiveKeymap,
} from "@/src/core";
import { SettingsRow } from "./controls.tsx";
import { coreShortcutBindings, useKeymapRevision, usePluginShortcutRows } from "../plugin-shortcuts";
import { shortcutsUnsaved, watchShortcutsUnsaved } from "../saved-shortcuts";

const SCOPES: { scope: KeyScope; labelKey: MessageKey }[] = [
	{ scope: "global", labelKey: "settingsMore.keyboard.scope.global" },
	{ scope: "right-panel", labelKey: "settingsMore.keyboard.scope.rightPanel" },
	{ scope: "chat", labelKey: "settingsMore.keyboard.scope.chat" },
	{ scope: "graph", labelKey: "settingsMore.keyboard.scope.graph" },
];

const ACTION_LABEL_KEYS: Record<KeyAction, MessageKey> = {
	"toggle-dictation": "settingsMore.keyboard.action.toggleDictation",
	"open-settings": "settingsMore.keyboard.action.openSettings",
	"open-model-picker": "settingsMore.keyboard.action.openModelPicker",
	"cycle-thinking": "settingsMore.keyboard.action.cycleThinking",
	"toggle-sidebar": "settingsMore.keyboard.action.toggleSidebar",
	"toggle-right-panel": "settingsMore.keyboard.action.toggleRightPanel",
	"close-right-panel-tab": "settingsMore.keyboard.action.closeRightPanelTab",
	"sessions-search": "settingsMore.keyboard.action.sessionsSearch",
	"focus-panel-left": "settingsMore.keyboard.action.focusPanelLeft",
	"focus-panel-right": "settingsMore.keyboard.action.focusPanelRight",
	"scroll-up": "settingsMore.keyboard.action.scrollUp",
	"scroll-down": "settingsMore.keyboard.action.scrollDown",
	"scroll-half-up": "settingsMore.keyboard.action.scrollHalfUp",
	"scroll-half-down": "settingsMore.keyboard.action.scrollHalfDown",
	"jump-graph": "settingsMore.keyboard.action.jumpGraph",
	"new-session": "settingsMore.keyboard.action.newSession",
	"rename-session": "settingsMore.keyboard.action.renameSession",
	"toggle-user-thinking": "settingsMore.keyboard.action.toggleUserThinking",
	"toggle-why": "settingsMore.keyboard.action.toggleWhy",
	"toggle-agent-thinking": "settingsMore.keyboard.action.toggleAgentThinking",
	"open-session-structure": "settingsMore.keyboard.action.openSessionStructure",
	"toggle-question-thread": "settingsMore.keyboard.action.toggleQuestionThread",
	find: "settingsMore.keyboard.action.find",
	"cheat-sheet": "settingsMore.keyboard.action.cheatSheet",
	"question-focus": "settingsMore.keyboard.action.questionFocus",
	"question-next-row": "settingsMore.keyboard.action.questionNextRow",
	"question-prev-row": "settingsMore.keyboard.action.questionPrevRow",
	"question-pick-row": "settingsMore.keyboard.action.questionPickRow",
	"question-pick-number": "settingsMore.keyboard.action.questionPickNumber",
	"question-submit": "settingsMore.keyboard.action.questionSubmit",
};

function actionLabel(id: KeyAction, t: Translate): string {
	return t(ACTION_LABEL_KEYS[id]);
}

function localizedCoreLabel(label: string, t: Translate): string {
	const action = KEYBOARD_ACTIONS.find((item) => item.label === label);
	return action ? actionLabel(action.id, t) : label;
}

function pluginScopeLabel(row: ResolvedPluginShortcut, t: Translate): string {
	const scope = row.shortcut.scope;
	if (scope === "app") return t("settingsMore.keyboard.scope.appWide");
	const parts: string[] = [];
	for (const kind of scope.sessions ?? []) {
		parts.push(kind === "teaching"
			? t("settingsMore.keyboard.scope.teaching")
			: kind === "practice"
				? t("settingsMore.keyboard.scope.practice")
				: t("settingsMore.keyboard.scope.free"));
	}
	if (scope.views?.length) parts.push(t("settingsMore.keyboard.scope.view", { views: scope.views.join(", ") }));
	return parts.join(" · ");
}

function pluginReasonLabel(reason: string, t: Translate): string {
	if (reason === "Not an allowed plugin action shortcut") return t("settingsMore.keyboard.pluginReasonInvalid");
	const corePrefix = "Conflicts with core shortcut: ";
	if (reason.startsWith(corePrefix)) {
		return t("settingsMore.keyboard.pluginReasonConflictCore", {
			action: localizedCoreLabel(reason.slice(corePrefix.length), t),
		});
	}
	const conflictPrefix = "Conflicts with ";
	if (reason.startsWith(conflictPrefix)) {
		return t("settingsMore.keyboard.pluginReasonConflictPlugin", { target: reason.slice(conflictPrefix.length) });
	}
	return reason;
}

/** The overrides map after ONE change (pure — exported for tests):
 *  binding null = reset the action to its default (key removed). */
export function nextOverrides(
	current: KeymapOverrides,
	id: KeymapAction,
	binding: string | null,
): KeymapOverrides {
	const next = { ...current };
	if (binding === null) delete next[id];
	else next[id] = binding;
	return next;
}

/** The other core action already on a key, which a second one may not take. */
function holderOf(binding: string, id: KeyAction): KeyAction | undefined {
	const overrides = loadOverrides();
	return KEYBOARD_ACTIONS.find(action => !action.displayOnly && action.id !== id && !!binding && (overrides[action.id] ?? action.binding) === binding)?.id;
}

export function KeyboardSection() {
	const { t } = useI18n();
	const controller = useOptionalInteractionLayers();
	const rootRef = useRef<HTMLDivElement>(null);
	const [overrides, setOverrides] = useState<KeymapOverrides>({});
	const [rebinding, setRebinding] = useState<KeymapAction | null>(null);
	const [rebindError, setRebindError] = useState<string | null>(null);
	const [nonce, setNonce] = useState(0);
	const revision = useKeymapRevision();
	const unsaved = useSyncExternalStore(watchShortcutsUnsaved, () => shortcutsUnsaved(window), () => false);
	const { candidates, rows: pluginRows } = usePluginShortcutRows();
	const beginRebind = (id: KeymapAction) => { setRebindError(null); setRebinding(id); };

	// localStorage is read post-mount (SSR-safe); `nonce` re-reads after writes.
	useEffect(() => {
		setOverrides(loadOverrides());
	}, [nonce, revision]);

	// The capture listener — only while a rebind is armed.
	useEffect(() => {
		if (!rebinding) return;
		const onKey = (e: KeyboardEvent) => {
			if (!isInteractionScopeEligible(rootRef.current, controller)) return;
			if (e.repeat || e.isComposing || e.keyCode === 229) return;
			if (e.key === "Escape") controller?.claimEscape(e);
			e.preventDefault();
			e.stopPropagation();
			if (e.key === "Escape") {
				setRebinding(null); setRebindError(null);
				return;
			}
			// Modifier keydowns arrive one by one (⌘ down, then ⇧, then the
			// key) — each is a keydown this capture listener sees. They are
			// not bindings; keep listening for the real key.
			if (e.key === "Control" || e.key === "Meta" || e.key === "Alt" || e.key === "Shift") return;
			const binding = eventBinding(e);
			if (!binding) return;
			// Enter, Tab and Escape stay with the host. An action may be given
			// back its own default, which for thinking level is Shift+Tab.
			const own = KEYBOARD_ACTIONS.find(action => action.id === rebinding)?.binding;
			if (binding !== own && /(?:^|\+)(?:enter|tab|escape|capslock|dead|process|unidentified)$/.test(binding)) {
				setRebindError(t("settingsMore.keyboard.reserved")); return;
			}
			const holder = rebinding.startsWith("plugin:") ? undefined : holderOf(binding, rebinding as KeyAction);
			if (holder) { setRebindError(t("settingsMore.keyboard.alreadyUsed", { action: actionLabel(holder, t) })); return; }
			const next = nextOverrides(loadOverrides(), rebinding, binding);
			if (rebinding.startsWith("plugin:")) {
				if (!isPluginShortcutBinding(binding)) { setRebindError(t("settingsMore.keyboard.invalidPlugin")); return; }
				const row = resolvePluginShortcuts(candidates, next, coreShortcutBindings(next)).find(row => row.id === rebinding);
				if (!row || row.status !== "active") {
					setRebindError(row?.reason ? pluginReasonLabel(row.reason, t) : t("settingsMore.keyboard.pluginUnavailable"));
					return;
				}
			}
			setRebindError(null);
			saveOverrides(next);
			setRebinding(null);
			setNonce((n) => n + 1);
		};
		window.addEventListener("keydown", onKey, true);
		return () => window.removeEventListener("keydown", onKey, true);
	}, [rebinding, controller, candidates, t]);

	function resetOne(id: KeyAction) {
		const holder = holderOf(KEYBOARD_ACTIONS.find(action => action.id === id)?.binding ?? "", id);
		if (holder) {
			setRebinding(null);
			setRebindError(t("settingsMore.keyboard.alreadyUsed", { action: actionLabel(holder, t) }));
			return;
		}
		setRebindError(null);
		saveOverrides(nextOverrides(loadOverrides(), id, null));
		setNonce((n) => n + 1);
	}

	function resetAll() {
		setRebindError(null);
		saveOverrides({});
		setNonce((n) => n + 1);
	}

	const overridden = (id: KeyAction) => overrides[id] !== undefined;

	return (
		<>
			{rebindError && <p role="alert" className="text-xs text-destructive">{rebindError}</p>}
			{SCOPES.map(({ scope, labelKey }) => {
				const actions = KEYBOARD_ACTIONS.filter((a) => a.scope === scope);
				if (!actions.length) return null;
				return (
					<div key={scope} ref={scope === "global" ? rootRef : undefined} data-testid={`kbd-scope-${scope}`}>
						<p className="mb-1 text-xs uppercase tracking-widest text-muted-foreground/70">{t(labelKey)}</p>
						<div className="flex flex-col gap-2">
							{actions.map((def) => {
								const effective = overrides[def.id] ?? def.binding;
								// A key saved twice fires only its last action.
								const winner = def.displayOnly || !effective ? undefined : effectiveKeymap().get(effective);
								const loser = winner && winner !== def.id ? actionLabel(winner, t) : undefined;
								return (
									<SettingsRow
										key={def.id}
										label={actionLabel(def.id, t)}
										hint={def.displayOnly ? t("settingsMore.keyboard.fixed") : loser ? t("settingsMore.keyboard.inactiveUsed", { action: loser }) : undefined}
										testid={`kbd-row-${def.id}`}
									>
										<span className="flex items-center gap-2">
											<kbd className="rounded-sm border border-border bg-muted px-1.5 py-0.5 font-ui text-xs">
												{rebinding === def.id ? t("settingsMore.keyboard.pressKeys") : effective ? formatBinding(effective) : t("settingsMore.keyboard.unbound")}
											</kbd>
											{def.displayOnly ? null : rebinding === def.id ? (
												<button
													type="button"
													onClick={() => { setRebinding(null); setRebindError(null); }}
													className="text-xs text-muted-foreground/70 underline-offset-2 hover:text-foreground hover:underline"
												>
													{t("common.cancel")}
												</button>
											) : (
												<>
													<button
														type="button"
														onClick={() => beginRebind(def.id)}
														data-testid={`kbd-rebind-${def.id}`}
														className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
													>
														{t("settingsMore.keyboard.rebind")}
													</button>
													{overridden(def.id) && (
														<button
															type="button"
															onClick={() => resetOne(def.id)}
															data-testid={`kbd-reset-${def.id}`}
															className="text-xs text-muted-foreground/70 underline-offset-2 hover:text-foreground hover:underline"
														>
															{t("settingsMore.keyboard.reset")}
														</button>
													)}
												</>
											)}
										</span>
									</SettingsRow>
								);
							})}
						</div>
					</div>
				);
			})}
			{[...new Set(pluginRows.map(row => row.pluginId))].map(pluginId => <div key={pluginId} data-testid={`kbd-plugin-${pluginId}`}>
				<p className="mb-1 text-xs uppercase tracking-widest text-muted-foreground/70">{pluginRows.find(row => row.pluginId === pluginId)!.pluginName}</p>
				<div className="flex flex-col gap-2">{pluginRows.filter(row => row.pluginId === pluginId).map(row => {
					const hintParts = [pluginScopeLabel(row, t)];
					if (row.reason) hintParts.push(t("settingsMore.keyboard.pluginInactive", { reason: pluginReasonLabel(row.reason, t) }));
					if (row.priorityOver) hintParts.push(t("settingsMore.keyboard.pluginPriority", { action: localizedCoreLabel(row.priorityOver, t) }));
					return <SettingsRow key={row.id} label={row.name}
						hint={hintParts.join(" · ")} testid={`kbd-row-${row.id}`}>
						<span className="flex items-center gap-2">
							<kbd className="rounded-sm border border-border bg-muted px-1.5 py-0.5 font-ui text-xs">{rebinding === row.id ? t("settingsMore.keyboard.pressKeys") : row.binding ? formatBinding(row.binding) : t("settingsMore.keyboard.unbound")}</kbd>
							{rebinding === row.id ? <button type="button" onClick={() => { setRebinding(null); setRebindError(null); }} className="text-xs text-muted-foreground">{t("common.cancel")}</button> : <>
								<button type="button" data-testid={`kbd-rebind-${row.id}`} onClick={() => beginRebind(row.id)} className="text-xs text-muted-foreground hover:underline">{t("settingsMore.keyboard.rebind")}</button>
								{row.binding && <button type="button" data-testid={`kbd-clear-${row.id}`} onClick={() => { saveOverrides(nextOverrides(loadOverrides(), row.id, "")); setNonce(n => n + 1); }} className="text-xs text-muted-foreground hover:underline">{t("settingsMore.keyboard.clear")}</button>}
								{overrides[row.id] !== undefined && <button type="button" data-testid={`kbd-reset-${row.id}`} onClick={() => { saveOverrides(nextOverrides(loadOverrides(), row.id, null)); setNonce(n => n + 1); }} className="text-xs text-muted-foreground hover:underline">{t("settingsMore.keyboard.reset")}</button>}
							</>}
						</span>
					</SettingsRow>;
				})}</div>
			</div>)}
			<div className="mt-1 flex items-center justify-between gap-3">
				{unsaved
					? <span role="alert" data-testid="kbd-unsaved" className="text-xs text-destructive">{t("settingsMore.keyboard.unsaved")}</span>
					: <span className="text-xs text-muted-foreground/70">{t("settingsMore.keyboard.saved")}</span>}
				<button
					type="button"
					onClick={resetAll}
					data-testid="kbd-reset-all"
					className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
				>
					{t("settingsMore.keyboard.resetAll")}
				</button>
			</div>
		</>
	);
}
