"use client";

import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import { HostDialog } from "@/components/host-dialog";
import type { ChatDeleteMode, ChatListItem, FolderDeletionScope } from "@/src/core";
import type { ChatRecordView } from "@/components/session-kind-catalog";
import { createTranslator, type Translate } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { formatApiError } from "@/lib/api-errors";

const EN_TRANSLATE = createTranslator("en");

/** The graph-traces checkbox copy (owner, 2026-09-24 flow rework — was
 *  the purge option's body in the two-button design): the
 *  graph-touching consequence says so, shared-topic survival included.
 *  Exported pure for render pins: the copy is design, not implementation. */
export const TRACES_COPY = {
	testid: "delete-traces",
	checkbox: "delete-traces-checkbox",
	title: "Also remove its graph traces",
	body: "This session’s topics, links, and events leave the graph too. Topics other sessions or imported notes also cover survive; topics only this session created are removed entirely.",
};

export interface DeleteDialogCopy {
	label: string;
	testid: string;
	heading: string;
	body: string;
	traces: { title: string; body: string } | null;
	/** Raw counts let the folder dialog re-render its copy in the active locale. */
	folderInput?: FolderDeleteInput;
}

export const SESSION_DELETE_COPY: DeleteDialogCopy = {
	label: "Delete session",
	testid: "delete-session-dialog",
	heading: "Delete session?",
	body: "This permanently removes the session — its messages, background jobs, and extraction records. Everything it added to the graph stays unless you check below. This cannot be undone.",
	traces: TRACES_COPY,
};

function sessionDeleteCopy(t: Translate): DeleteDialogCopy {
	return {
		label: t("dialogs.deleteSession.label"),
		testid: "delete-session-dialog",
		heading: t("dialogs.deleteSession.heading"),
		body: t("dialogs.deleteSession.introGraph"),
		traces: {
			title: t("dialogs.deleteSession.tracesTitle"),
			body: t("dialogs.deleteSession.tracesBody"),
		},
	};
}

export interface FolderDeleteInput {
	sessions: number;
	noRecord?: number;
	subfolders: number;
	notes: number;
	parentName: string | null;
}

/** The folder Delete's wording (owner, 2026-11-18): the session dialog's
 *  shape, plural, saying what goes and where notes move. */
export function folderDeleteCopy(input: FolderDeleteInput, t: Translate = EN_TRANSLATE): DeleteDialogCopy {
	const sessions = t(input.sessions === 1 ? "dialogs.deleteFolder.sessionOne" : "dialogs.deleteFolder.sessionMany", { count: input.sessions });
	const what = input.subfolders
		? t("dialogs.deleteFolder.whatPair", {
			sessions,
			subfolders: t(input.subfolders === 1 ? "dialogs.deleteFolder.subfolderOne" : "dialogs.deleteFolder.subfolderMany", { count: input.subfolders }),
		})
		: sessions;
	const allWithoutRecord = input.noRecord === input.sessions;
	const records = t(allWithoutRecord ? "dialogs.deleteFolder.recordsWithoutExtraction" : "dialogs.deleteFolder.recordsWithExtraction");
	const notes = input.notes
		? t(input.notes === 1 ? "dialogs.deleteFolder.notesOne" : "dialogs.deleteFolder.notesMany", {
			count: input.notes,
			target: input.parentName === null
				? t("dialogs.deleteFolder.targetTopLevel")
				: t("dialogs.deleteFolder.targetParent", { name: input.parentName }),
		})
		: "";
	const bodyKey = allWithoutRecord
		? (notes ? "dialogs.deleteFolder.bodyNoGraphNotes" : "dialogs.deleteFolder.bodyNoGraph")
		: (notes ? "dialogs.deleteFolder.bodyGraphNotes" : "dialogs.deleteFolder.bodyGraph");
	return {
		label: t("dialogs.deleteFolder.label"),
		testid: "delete-folder-dialog",
		heading: t("dialogs.deleteFolder.heading"),
		body: t(bodyKey, { what, records, notes }),
		traces: allWithoutRecord ? null : {
			title: t("dialogs.deleteFolder.tracesTitle"),
			body: t("dialogs.deleteFolder.tracesBody"),
		},
		folderInput: input,
	};
}

/** What the dialog offers for a session's record (stage C, owner C4/q52):
 *  the graph keeps its exact copy; a plugin record that declares purge gets
 *  the same checkbox in its own words; an unavailable record shows it
 *  disabled with the reason; a record without purge (or no record —
 *  practice) offers nothing. Pure, for render pins. */
export interface DeletionChoice {
	intro: string;
	traces: { title: string; body: string; disabled: boolean } | null;
}
export function deletionChoice(record: ChatRecordView, t: Translate = EN_TRANSLATE): DeletionChoice {
	switch (record.status) {
		case "graph":
			return { intro: t("dialogs.deleteSession.introGraph"), traces: { title: t("dialogs.deleteSession.tracesTitle"), body: t("dialogs.deleteSession.tracesBody"), disabled: false } };
		case "none":
			return { intro: t("dialogs.deleteSession.introNoRecord"), traces: null };
		case "plugin":
			return record.record.purge
				? { intro: t("dialogs.deleteSession.introPluginPurge", { record: record.record.label }),
					traces: {
						title: t("dialogs.deleteSession.pluginTracesTitle", { record: record.record.label }),
						body: t("dialogs.deleteSession.pluginTracesBody", { plugin: record.record.pluginName, record: record.record.label }),
						disabled: false,
					} }
				: { intro: t("dialogs.deleteSession.introPluginKeep", { record: record.record.label }), traces: null };
		case "unavailable":
			return { intro: t("dialogs.deleteSession.introUnavailable"),
				traces: { title: t("dialogs.deleteSession.unavailableTracesTitle"), body: t("dialogs.deleteSession.unavailableTracesBody"), disabled: true } };
	}
}

/**
 * Session deletion (wave 6 chunk A; owner flow rework 2026-09-24) — THE
 * destructive-confirmation surface, portaled z-50 like the setup dialog,
 * now in the node dialog's shape (the two must read as one design):
 *
 *   - red title "Delete session?" in the abort-turn look (owner, 2026-10-13
 *     polish: text-sm font-semibold JetBrains Mono via the UI default —
 *     the serif display title is gone), the session name below it in
 *     JetBrains Mono at normal text-sm size (was sized-up text-lg), no
 *     code-block chrome;
 *   - ONE unchecked-by-default checkbox "Also remove its graph traces"
 *     (unchecked = preserve: the session record, its jobs, and its
 *     extraction bookkeeping die; the graph keeps every contribution.
 *     checked = purge: the session's ledger traces go too);
 *   - a bottom row Cancel + destructive-red Delete, exactly the node
 *     dialog's pair.
 *
 * Retryable failures render honestly with a Try-again: 409 turn_in_flight /
 * jobs_running ("wait for running work") and 503 extraction_winding_down
 * ("in a moment") both clear on their own — the server's error line is
 * already written for the user; we show it verbatim. Try-again is just
 * Delete pressed again — the mode re-derives from the checkbox.
 */
export function DeleteSessionDialog({
	chat,
	record = { status: "graph" },
	onClose,
	onDeleted,
}: {
	/** The session up for deletion; null = closed. */
	chat: Pick<ChatListItem, "id" | "title"> | null;
	/** What the session extracts into, from the client kind catalog. */
	record?: ChatRecordView;
	onClose: () => void;
	/** Success path — the sidebar owns navigation + list patching. */
	onDeleted: (id: string, mode: ChatDeleteMode, graphRevision: number) => void;
}) {
	const { t, locale } = useI18n();
	const [traces, setTraces] = useState(false);
	const [busy, setBusy] = useState(false);
	// Retry IS pressing Delete again: the mode always derives from the
	// checkbox's current state (a toggle between failure and retry is a
	// change of intent, honored as such — the checkbox is disabled while
	// busy, so no mid-flight switches).
	const [failure, setFailure] = useState<{ code: string; error: string } | null>(null);

	// Fresh state per session: closing resets, opening a new chat starts clean.
	useEffect(() => {
		if (!chat) {
			setTraces(false);
			setBusy(false);
			setFailure(null);
		}
	}, [chat]);

	const choice = deletionChoice(record, t);
	const run = async () => {
		if (!chat || busy) return;
		const mode: ChatDeleteMode = traces && choice.traces && !choice.traces.disabled ? "purge" : "preserve";
		setBusy(true);
		setFailure(null);
		try {
			const res = await fetch(`/api/chats/${chat.id}?mode=${mode}`, { method: "DELETE" });
			const body = (await res.json()) as {
				ok?: boolean;
				error?: string;
				code?: string;
				params?: Record<string, string | number>;
				detail?: string;
				graphRevision?: number;
			};
			if (!res.ok) {
				// 409 (turn/jobs running) and 503 (extraction winding down) are
				// both retryable — keep the dialog open, show the server's line.
				setFailure({
					code: body.code ?? "error",
					error: formatApiError({
						locale, t, body, status: res.status,
						fallbackKey: "errors.fallback.deleteSession",
						legacyFallbackKey: "dialogs.delete.failedStatus",
					}),
				});
				setBusy(false);
				return;
			}
			onDeleted(chat.id, mode, body.graphRevision ?? 0);
		} catch {
			setFailure({ code: "network", error: t("dialogs.delete.networkError") });
			setBusy(false);
		}
	};

	if (!chat) return null;

	return <DeleteSessionBody
				chat={chat}
				choice={choice}
				traces={traces}
				busy={busy}
				failure={failure}
				onTraces={(next) => setTraces(next)}
				onClose={onClose}
				onRun={() => void run()}
				renderFrame={(frame) => <HostDialog open frame={frame} onClose={() => {
					if (busy) return "blocked";
					onClose(); return "closed";
				}} backdropProps={{ className: "fixed inset-0 z-50 flex items-center justify-center bg-background/80" }}>{frame.props.children}</HostDialog>}
			/>;
}

/** The dialog's pure body — exported for SSR pins (the settings-dialog /
 *  node-dialog body pattern). The wrapper owns state + effects + portal. */
export function DeleteSessionBody({
	chat,
	traces,
	busy,
	failure,
	onTraces,
	onClose,
	onRun,
	renderFrame,
	copy,
	choice,
}: {
	chat: Pick<ChatListItem, "id" | "title">;
	choice?: DeletionChoice;
	/** The traces checkbox — unchecked by default (preserve). */
	traces: boolean;
	busy: boolean;
	failure: { code: string; error: string } | null;
	onTraces: (next: boolean) => void;
	onClose: () => void;
	onRun: () => void;
	renderFrame?: (frame: ReactElement<{ children: ReactNode }>) => ReactNode;
	/** The wording; the folder Delete reuses this exact surface. */
	copy?: DeleteDialogCopy;
}) {
	const { t } = useI18n();
	const resolvedCopy = copy ?? sessionDeleteCopy(t);
	const resolvedChoice = choice ?? {
		intro: resolvedCopy.body,
		traces: resolvedCopy.traces ? { ...resolvedCopy.traces, disabled: false } : null,
	};
	const traceChoice = resolvedChoice.traces;
	const frame = (
		<div
			role="dialog"
			aria-modal="true"
			aria-label={resolvedCopy.label}
			data-testid={resolvedCopy.testid}
			onClick={(e) => e.stopPropagation()}
			className="w-[32rem] max-w-[calc(100vw-2rem)] rounded-xl border bg-card p-5 shadow-xl"
		>
			<h2 className="text-sm font-semibold text-destructive">{resolvedCopy.heading}</h2>
			{/* The session name below the title in JetBrains Mono (owner,
			    2026-09-24): no code-block chrome — the font already says
			    code. Owner, 2026-10-13 polish: normal text-sm size (was
			    sized-up text-lg), still white. Same shape as the node
			    dialog. */}
			<div className="mt-1.5">
				<code data-testid="session-name-code" className="font-mono text-sm text-foreground">
					{chat.title}
				</code>
			</div>
			<p className="mt-2 text-sm text-muted-foreground">{resolvedChoice.intro}</p>
			{traceChoice && (
				<label
					data-testid={TRACES_COPY.testid}
					className={"mt-4 flex items-start gap-2.5 rounded-lg border border-border/60 px-4 py-3 " + (traceChoice.disabled ? "opacity-60" : "cursor-pointer")}
				>
					<input
						type="checkbox"
						data-testid={TRACES_COPY.checkbox}
						checked={traces && !traceChoice.disabled}
						onChange={(e) => onTraces(e.target.checked)}
						disabled={busy || traceChoice.disabled}
						className="mt-0.5 size-4 shrink-0 accent-primary"
					/>
					<span className="min-w-0">
						<span className="block text-sm text-foreground">{traceChoice.title}</span>
						<span className="mt-1 block text-xs text-muted-foreground">{traceChoice.body}</span>
					</span>
				</label>
			)}
			{failure && (
				<div
					role="alert"
					data-testid="delete-failure"
					className="mt-3 rounded-sm border border-border/60 px-3 py-2 text-xs"
				>
					<span className="text-foreground">{failure.error}</span>
					<button
						type="button"
						data-testid="delete-retry"
						onClick={onRun}
						disabled={busy}
						className="ml-3 text-xs text-foreground underline-offset-2 hover:underline disabled:opacity-40"
					>
						{t("dialogs.delete.tryAgain")}
					</button>
				</div>
			)}
			{/* The node dialog's exact bottom row: quiet Cancel, destructive
			    red Delete (border + text, fill on hover — the app's
			    established destructive pair). */}
			<div className="mt-4 flex justify-end gap-2">
				<button
					type="button"
					data-testid="delete-cancel"
					onClick={onClose}
					disabled={busy}
					className="rounded-sm px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
				>
					{t("common.cancel")}
				</button>
				<button
					type="button"
					data-testid="delete-confirm"
					onClick={onRun}
					disabled={busy}
					className="rounded-sm border border-destructive/50 bg-destructive/10 px-3 py-1.5 text-xs text-destructive transition-colors hover:bg-destructive/20 disabled:opacity-40"
				>
					{busy ? t("dialogs.delete.deleting") : t("common.delete")}
				</button>
			</div>
		</div>
	);
	return renderFrame ? renderFrame(frame) : frame;
}
/** The sidebar's folder Delete, on the session dialog's surface: the same
 *  unchecked traces box, the same retryable-failure line. */
export function DeleteFolderDialog({
	folder,
	onClose,
	onDeleted,
	onStale,
}: {
	folder: { id: string; name: string; copy: DeleteDialogCopy; scope: FolderDeletionScope } | null;
	onStale: (message: string) => void;
	onClose: () => void;
	onDeleted: (result: { deletedChatIds: string[]; graphRevision: number }) => void;
}) {
	const { t, locale } = useI18n();
	const [traces, setTraces] = useState(false);
	const [busy, setBusy] = useState(false);
	const [failure, setFailure] = useState<{ code: string; error: string } | null>(null);
	useEffect(() => {
		if (!folder) {
			setTraces(false);
			setBusy(false);
			setFailure(null);
		}
	}, [folder]);

	const run = async () => {
		if (!folder || busy) return;
		const mode: ChatDeleteMode = traces && folder.copy.traces ? "purge" : "preserve";
		setBusy(true);
		setFailure(null);
		try {
			const res = await fetch(`/api/graph/sources/folders/${encodeURIComponent(folder.id)}?mode=${mode}`, {
				method: "DELETE",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(folder.scope),
			});
			const body = (await res.json()) as { error?: string; code?: string; params?: Record<string, string | number>; detail?: string; graphRevision?: number; deletedChatIds?: string[] };
			if (body.code === "folder_scope_changed" || body.code === "not_found") {
				onStale(formatApiError({
					locale, t, body, status: res.status,
					fallbackKey: "errors.fallback.deleteFolder",
					legacyFallbackKey: "dialogs.delete.folderChanged",
				}));
				return;
			}
			if (!res.ok) {
				setFailure({
					code: body.code ?? "error",
					error: formatApiError({
						locale, t, body, status: res.status,
						fallbackKey: "errors.fallback.deleteFolder",
						legacyFallbackKey: "dialogs.delete.failedStatus",
					}),
				});
				setBusy(false);
				return;
			}
			onDeleted({ deletedChatIds: body.deletedChatIds ?? [], graphRevision: body.graphRevision ?? 0 });
		} catch {
			setFailure({ code: "network", error: t("dialogs.delete.networkError") });
			setBusy(false);
		}
	};

	if (!folder) return null;
	const copy = folder.copy.folderInput ? folderDeleteCopy(folder.copy.folderInput, t) : folder.copy;
	return <DeleteSessionBody
				chat={{ id: folder.id, title: folder.name }}
				copy={copy}
				traces={traces}
				busy={busy}
				failure={failure}
				onTraces={(next) => setTraces(next)}
				onClose={onClose}
				onRun={() => void run()}
				renderFrame={(frame) => <HostDialog open frame={frame} onClose={() => {
					if (busy) return "blocked";
					onClose(); return "closed";
				}} backdropProps={{ className: "fixed inset-0 z-50 flex items-center justify-center bg-background/80" }}>{frame.props.children}</HostDialog>}
			/>;
}
