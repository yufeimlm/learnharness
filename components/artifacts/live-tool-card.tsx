"use client";

import { TranscriptChevron, TranscriptSummary } from "@/components/transcript-entry";
import { BrailleSpinner } from "@/components/braille-spinner";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { toolActivityLabel } from "@/src/core";
import type { ArtifactPartProps } from "@/src/core";
import type { MessageKey } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";

/**
 * The LIVE tool-input card (owner, streaming round 2026-10-01): what a
 * tool call looks like while the agent WRITES it. A tool part sits in
 * `input-streaming` for its whole execution (the bridge defers
 * input-available to tool_execution_end), so this card IS the working
 * state — spinner + shimmered activity label in the header (the retired
 * transcript bottom line's text, same recipe as the thinking row), and
 * the streaming input itself watchable on expand. The moment the call
 * settles, the part re-renders through the artifact registry and the
 * quiet settled card replaces this one.
 *
 * The one working-state grammar everywhere (owner): Braille spinner +
 * Shimmer(duration 1) — the thinking row, this card, the sidebar row.
 */
interface StreamingToolPart {
	type: string;
	state: string;
	toolCallId: string;
	input?: unknown;
}

const ACTIVITY_KEYS: Record<string, MessageKey> = {
	"Reading a file…": "content.liveTool.activity.read",
	"Listing a directory…": "content.liveTool.activity.ls",
	"Finding files…": "content.liveTool.activity.find",
	"Searching file contents…": "content.liveTool.activity.grep",
	"Dispatching research…": "content.liveTool.activity.research",
	"Building a demo…": "content.liveTool.activity.demo",
	"Making a visual…": "content.liveTool.activity.visual",
	"Reading a PDF…": "content.liveTool.activity.pdf",
	"Drawing up the plan…": "content.liveTool.activity.planInit",
	"Concluding the assessment…": "content.liveTool.activity.probeDone",
	"Writing a question…": "content.liveTool.activity.question",
	"Working…": "content.liveTool.activity.generic",
};

export function LiveToolCard({ part }: ArtifactPartProps) {
	const { t } = useI18n();
	const p = part as StreamingToolPart;
	const tool = p.type.replace(/^tool-/, "");
	const activity = toolActivityLabel(tool);
	const activityKey = ACTIVITY_KEYS[activity];
	const localizedActivity = activityKey ? t(activityKey) : activity;
	const inp = (p.input ?? {}) as Record<string, unknown>;
	// The headline argument (ToolCallCard's rule, shown as given): path for
	// read/ls, pattern for find/grep, session for list_propositions.
	let arg = "";
	if (typeof inp.path === "string" && inp.path) arg = inp.path;
	else if (typeof inp.pattern === "string" && inp.pattern) arg = inp.pattern;
	else if (typeof inp.session === "string" && inp.session) arg = inp.session;

	const hasInput = p.input != null && Object.keys(inp).length > 0;

	return (
		<details
			data-testid="live-tool-card"
			data-tool={tool}
			className="group w-full max-w-2xl select-none"
		>
			<TranscriptSummary>
				<BrailleSpinner label={t("content.liveTool.liveLabel", { activity: localizedActivity })} />
				<Shimmer duration={1} className="text-xs">
					{localizedActivity}
				</Shimmer>
				{arg && <span className="truncate">{arg}</span>}
				<TranscriptChevron />
			</TranscriptSummary>
			<div className="mt-2 rounded-xl border bg-card p-3 text-xs">
				<div className="mb-1 font-medium uppercase tracking-wide text-muted-foreground">{t("content.liveTool.inputStreaming")}</div>
				<pre className="max-h-32 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px] leading-relaxed">
					{hasInput ? JSON.stringify(p.input, null, 2) : "…"}
				</pre>
			</div>
		</details>
	);
}
