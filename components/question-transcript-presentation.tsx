"use client";

import type { Ref } from "react";
import { ToolContentResponse } from "@/components/ai-elements/message";
import { useDisclosure } from "@/components/disclosure-store";
import { blurAfterPointerClick } from "@/components/focus-hygiene";
import { TranscriptChevron, transcriptDisclosureTriggerClass } from "@/components/transcript-entry";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/provider";

export const QUESTION_TRANSCRIPT_CARD = "rounded-xl border bg-card text-card-foreground";
export const QUESTION_NEUTRAL_STATUS_COLOR = "var(--muted-foreground)";
const DISCLOSURE_KEYS = {
	Why: { label: "learning.question.why", hide: "learning.question.hideWhy", prefix: "learning.question.whyPrefix" },
	Answer: { label: "learning.question.answer", hide: "learning.question.hideAnswer", prefix: "learning.question.answerPrefix" },
} as const;

/** The posed content stays readable as Markdown, regardless of the outcome. */
export function QuestionTranscriptPrompt({ question, details, questionRef, detailsRef }: {
	question: string;
	details?: string;
	questionRef?: Ref<HTMLDivElement>;
	detailsRef?: Ref<HTMLDivElement>;
}) {
	return <>
		<div ref={questionRef} className="mb-3 font-medium">
			<ToolContentResponse>{question}</ToolContentResponse>
		</div>
		{details && <div ref={detailsRef} className="mb-3 text-sm text-muted-foreground">
			<ToolContentResponse>{details}</ToolContentResponse>
		</div>}
	</>;
}

/** Why and Answer share the same presentation and disclosure setting. */
export function QuestionDisclosure({ label, text }: { label: "Why" | "Answer"; text: string }) {
	const { t } = useI18n();
	const [open, setOpen] = useDisclosure("why");
	const keys = DISCLOSURE_KEYS[label];
	return (
		<div className="mt-2" data-testid={label === "Why" ? "tucked-explanation" : "tucked-answer"}>
			<button
				type="button"
				aria-expanded={open}
				onClick={event => {
					setOpen(v => !v);
					blurAfterPointerClick(event);
				}}
				className={cn(transcriptDisclosureTriggerClass, "w-fit font-medium")}
			>
				{open ? t(keys.hide) : t(keys.label)}
				<TranscriptChevron />
			</button>
			{open && (
				<div className="mt-1.5 rounded-lg bg-muted py-2 text-sm text-foreground/50">
					<span className="font-medium text-muted-foreground">{t(keys.prefix)}</span>
					{/* Keep the first paragraph next to its label; later paragraphs remain separate. */}
					<ToolContentResponse className="inline [&>p:first-child]:inline [&>p:first-child]:m-0">{text}</ToolContentResponse>
				</div>
			)}
		</div>
	);
}
