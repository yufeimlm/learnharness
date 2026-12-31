import type { PluginBadgeProps, PluginFrontendContext } from "learnharness-plugin-api";
import { mountDisclosure } from "./disclosure.ts";
import { createTranslator, translateTestMessage } from "./i18n.ts";
import type { CodingTestResult } from "./test-result.ts";

export function testResultBadge({ status }: CodingTestResult, locale?: unknown): PluginBadgeProps {
  const t = createTranslator(locale);
  if (status === "passed") return { text: t("result.testsPassed"), color: "var(--lh-success)" };
  if (status === "failed") return { text: t("result.testsFailed"), color: "var(--lh-error)" };
  return { text: t("result.couldNotRun") };
}

/** Output stays in the provided footer/body. Only legacy hosts need us to mount the badge. */
export function mountTestResult(container: HTMLElement, ui: Pick<PluginFrontendContext["ui"], "mountBadge">, result: CodingTestResult, signal: AbortSignal, legacyBadge?: { headerContainer?: HTMLElement }, locale?: unknown): () => void {
  if (signal.aborted) return () => {};
  const t = createTranslator(locale);
  const document = container.ownerDocument;
  const root = document.createElement("div");
  root.className = "lh-coding-test-result";
  root.dataset.testStatus = result.status;
  const badgeRoot = legacyBadge ? document.createElement("span") : undefined;
  if (badgeRoot) {
    badgeRoot.className = "lh-coding-test-result__badge";
    badgeRoot.dataset.testStatus = result.status;
    (legacyBadge?.headerContainer ?? root).append(badgeRoot);
  }
  container.append(root);
  let badge: ReturnType<PluginFrontendContext["ui"]["mountBadge"]> | undefined;
  let outputCleanup: (() => void) | undefined;
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    signal.removeEventListener("abort", dispose);
    try { outputCleanup?.(); }
    finally {
      try { badge?.dispose(); }
      finally { badgeRoot?.remove(); root.remove(); }
    }
  };
  signal.addEventListener("abort", dispose, { once: true });
  try {
    if (badgeRoot) {
      badge = ui.mountBadge(badgeRoot, testResultBadge(result, locale), { signal });
      if (disposed) { badge.dispose(); return dispose; }
    }
    if (result.stdout !== "" || result.stderr !== "" || result.message || result.stdoutTruncated || result.stderrTruncated) {
      outputCleanup = mountDisclosure(root, "test-output", t("result.testOutput"), signal, body => {
        if (result.message) {
          const message = document.createElement("p");
          message.textContent = translateTestMessage(locale, result.message);
          body.append(message);
        }
        for (const [label, text, truncated] of [[t("result.stdout"), result.stdout, result.stdoutTruncated], [t("result.stderr"), result.stderr, result.stderrTruncated]] as const) {
          if (text !== "") {
            const block = document.createElement("div");
            block.className = "lh-coding-question";
            const heading = document.createElement("div");
            heading.className = "lh-coding-question__header";
            heading.textContent = label;
            const output = document.createElement("pre");
            output.textContent = text;
            block.append(heading, output);
            body.append(block);
          }
          if (truncated) {
            const notice = document.createElement("p");
            notice.textContent = t("result.outputTruncated", { label });
            body.append(notice);
          }
        }
      }, t("result.hideTestOutput"));
      if (disposed) outputCleanup();
    }
  } catch (error) { dispose(); throw error; }
  return dispose;
}
