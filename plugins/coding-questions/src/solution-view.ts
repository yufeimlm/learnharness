import type { PluginFrontendContext } from "learnharness-plugin-api";
import { mountDisclosure } from "./disclosure.ts";
import { createTranslator } from "./i18n.ts";

/** Historical questions without a model solution are never backfilled. */
export function mountModelSolution(container: HTMLElement, ui: Pick<PluginFrontendContext["ui"], "mountMarkdown">, value: unknown, signal: AbortSignal, locale?: unknown): () => void {
  if (typeof value !== "string" || !/\S/.test(value)) return () => {};
  const t = createTranslator(locale);
  return mountDisclosure(container, "model-solution", t("solution.show"), signal, body => {
    const markdown = ui.mountMarkdown(body, { text: value }, { signal });
    return () => markdown.dispose();
  }, t("solution.hide"));
}
