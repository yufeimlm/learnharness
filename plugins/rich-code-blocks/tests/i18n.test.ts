import assert from "node:assert/strict";
import test from "node:test";
import { checkSource, checkSvgSize, DEFAULT_SETTINGS, familyLabel, parseChange, parseSettings, SOURCE_LIMITS, SVG_LIMIT } from "../src/contract.ts";
import { createTranslator, localizeError, normalizeLocale } from "../src/i18n.ts";
import { TEX_QUEUE_LIMIT } from "../src/contract.ts";
import { texErrorMessage } from "../src/tex-diagnostics.ts";
import { TexRunner, type WorkerLike } from "../src/tex-runner.ts";

class FakeWorker implements WorkerLike {
  onmessage: WorkerLike["onmessage"] = null;
  onerror: WorkerLike["onerror"] = null;
  onmessageerror: WorkerLike["onmessageerror"] = null;
  messages: { id: number; source: string; resourcesUrl: string; locale?: unknown }[] = [];
  postMessage(data: { id: number; source: string; resourcesUrl: string; locale?: unknown }): void { this.messages.push(data); }
  terminate(): void {}
}

test("locale falls back to English unless the exact Chinese locale is active", () => {
  assert.equal(normalizeLocale("zh-CN"), "zh-CN");
  for (const value of [undefined, null, "en", "zh", "zh-cn", "ZH-CN", 1]) assert.equal(normalizeLocale(value), "en");
  assert.equal(familyLabel("chemicalStructures"), "Chemical structures");
  assert.equal(familyLabel("chemicalStructures", "zh-cn"), "Chemical structures");
  assert.equal(familyLabel("chemicalStructures", "zh-CN"), "化学结构");
});

test("Chinese templates interpolate and preserve missing placeholders", () => {
  const t = createTranslator("zh-CN");
  assert.equal(t("contract.sourceTooLarge", { language: "abc", limit: 16 }), "abc 源码超过 16 KiB 限制。");
  assert.equal(t("tex.timeout", { seconds: 10 }), "TeX 渲染超过了 10 秒。");
  assert.equal(t("contract.sourceTooLarge"), "{language} 源码超过 {limit} KiB 限制。");
});

test("source, SVG and settings errors localize without changing default English or data contracts", () => {
  assert.throws(() => checkSource("abc", " \n\t", "zh-CN"), /abc 源码为空。/);
  assert.throws(() => checkSource("abc", "x".repeat(SOURCE_LIMITS.abc + 1), "zh-CN"), /abc 源码超过 16 KiB 限制。/);
  assert.throws(() => checkSource("abc", ""), /Empty abc source\./);
  assert.throws(() => checkSvgSize("x".repeat(SVG_LIMIT + 1), "zh-CN"), /渲染的 SVG 超过 2 MiB 限制。/);
  assert.throws(() => parseSettings({ ...DEFAULT_SETTINGS, version: 2 }, "zh-CN"), /设置版本不受支持；已保存的文件未更改。/);
  assert.throws(() => parseChange(null, "zh-CN"), /需要提供功能类别和布尔类型的启用值。/);
  assert.throws(() => parseChange({}, "zh-CN"), /需要提供已知的功能类别和布尔类型的启用值。/);
  assert.deepEqual(parseSettings(DEFAULT_SETTINGS, "zh-CN"), DEFAULT_SETTINGS);
});

test("TeX diagnostics translate only the fixed framing and keep engine details and source", () => {
  const source = "\\usepackage{tikz}\n\\begin{document}\n\\unknowncommand\n\\end{document}";
  const error = Object.assign(new Error("TeX compilation failed."), { texLog: "private preamble\n! Undefined control sequence.\nl.4 \\unknowncommand\n? " });
  assert.equal(texErrorMessage(error, source, "zh-CN"), "TeX 编译失败：Undefined control sequence. 第 3 行：\\unknowncommand");
  assert.equal(texErrorMessage(error, source), "TeX compilation failed: Undefined control sequence. Line 3: \\unknowncommand");
  assert.equal(texErrorMessage(null, "", "zh-CN"), "TeX 渲染失败。");
  assert.equal(texErrorMessage(Object.assign(new Error("TeX compilation failed."), { texLog: "" }), "", "zh-CN"), "TeX 编译失败。");
  const bounded = texErrorMessage(Object.assign(new Error("TeX compilation failed."), { texLog: "! " + "🙂".repeat(2000) }), "", "zh-CN");
  assert.ok(new TextEncoder().encode(bounded).length <= 2048);
});

test("TeX runner sends locale with jobs and localizes its own queue, timeout and cancellation errors", async () => {
  const worker = new FakeWorker();
  const runner = new TexRunner(new URL("http://local/assets/tex-worker.js"), new URL("http://local/assets/tex/"), () => worker, 100, "zh-CN");
  const first = runner.render("TeX", new AbortController().signal);
  assert.equal(worker.messages[0]!.locale, "zh-CN");
  const active = new AbortController(), cancelled = runner.render("next", active.signal);
  active.abort();
  await assert.rejects(cancelled, error => (error as Error).name === "AbortError" && error instanceof Error && error.message === "已取消渲染。");
  runner.dispose();
  await assert.rejects(first, error => (error as Error).name === "AbortError" && error instanceof Error && error.message === "已取消渲染。");

  const blockedWorker = new FakeWorker();
  const blocked = new TexRunner(new URL("http://local/assets/tex-worker.js"), new URL("http://local/assets/tex/"), () => blockedWorker, 100, "zh-CN");
  const queued = Array.from({ length: TEX_QUEUE_LIMIT + 1 }, () => blocked.render("TeX", new AbortController().signal));
  await assert.rejects(blocked.render("extra", new AbortController().signal), /TeX 渲染队列已满（正在等待 16 个任务）。/);
  blocked.dispose();
  await Promise.allSettled(queued);

  const slow = new TexRunner(new URL("http://local/assets/tex-worker.js"), new URL("http://local/assets/tex/"), () => new FakeWorker(), 5, "zh-CN");
  await assert.rejects(slow.render("TeX", new AbortController().signal), /TeX 渲染超过了 0.005 秒。/);
  slow.dispose();
});

test("known backend errors map only for Chinese display", () => {
  assert.equal((localizeError("zh-CN", new Error("Rich code blocks is disabled.")) as Error).message, "富代码块已停用。");
  assert.equal((localizeError("zh-CN", new Error("disk failure")) as Error).message, "disk failure");
  assert.equal((localizeError("en", new Error("Rich code blocks is disabled.")) as Error).message, "Rich code blocks is disabled.");
});
