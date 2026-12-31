import assert from "node:assert/strict";
import { it } from "node:test";
import type { PluginSessionViewInput } from "learnharness-plugin-api";
import { exportRaster } from "../src/geometry.ts";
import { createTranslator, localizeError, normalizeLocale } from "../src/i18n.ts";
import { parsePoseResponse } from "../src/poses.ts";
import { referenceFor } from "../src/reference.ts";
import { colorError, imageScaleError, parseSettings } from "../src/settings.ts";

it("locale falls back to English unless the exact Chinese locale is active", () => {
  assert.equal(normalizeLocale("zh-CN"), "zh-CN");
  for (const value of [undefined, null, "en", "zh", "zh-cn", "ZH-CN", 1]) assert.equal(normalizeLocale(value), "en");
  assert.equal(createTranslator(undefined)("surface.title"), "Drawing pad");
  assert.equal(createTranslator("zh-cn")("surface.title"), "Drawing pad");
  assert.equal(createTranslator("zh-CN")("surface.title"), "画板");
});

it("Chinese templates interpolate and preserve missing placeholders", () => {
  const t = createTranslator("zh-CN");
  assert.equal(t("sheet.toolsSelected", { tool: "画笔" }), "绘图工具。当前选中：画笔。");
  assert.equal(t("fonts.loadFailed", { status: 404 }), "无法加载题目参考所用的字体（HTTP 404）。");
  assert.equal(t("sheet.toolsSelected"), "绘图工具。当前选中：{tool}。");
});

it("settings validation and parser errors localize without changing accepted data", () => {
  assert.equal(colorError("#abcdef"), undefined);
  assert.match(colorError("red", "zh-CN")!, /六位十六进制颜色/);
  assert.equal(imageScaleError(25), undefined);
  assert.match(imageScaleError(0, "zh-CN")!, /大于 0 且不超过 100/);
  assert.match(imageScaleError(0, "en")!, /greater than 0 and at most 100/);
  assert.deepEqual(parseSettings({ revision: 1, darkInkColor: "#ABCDEF", lightInkColor: "#000000" }, "zh-CN"),
    { revision: 1, darkInkColor: "#abcdef", lightInkColor: "#000000", imageScale: 50, showQuestion: false });
  assert.throws(() => parseSettings(null, "zh-CN"), /画板设置无效/);
  assert.throws(() => parseSettings(null), /Invalid Drawing Pad settings/);
});

it("question references localize only first-party labels and synthetic options", () => {
  const question = { id: "q", kind: "quiz", question: "题干内容", context: "上下文内容", mode: "multi-select",
    options: [{ value: "a", label: "选项 A" }], questionType: "predict",
    occurrence: { messageId: "m", contentIndex: 0, toolCallId: "q", toolName: "quiz" } };
  const reference = referenceFor({ type: "answer", question, revealed: true, available: true } as unknown as PluginSessionViewInput, "zh-CN")!;
  assert.equal(reference.label, "预测题");
  assert.equal(reference.extra, "我不知道");
  assert.equal(reference.question, "题干内容");
  assert.equal(reference.context, "上下文内容");
  assert.deepEqual(reference.options, [{ label: "选项 A" }]);
  const ask = referenceFor({ type: "answer", question: { ...question, kind: "ask" }, revealed: true, available: true } as unknown as PluginSessionViewInput, "zh-CN")!;
  assert.equal(ask.extra, "其他…");
  const problem = referenceFor({ type: "thinking", problem: { statement: "练习题干" } } as unknown as PluginSessionViewInput, "zh-CN")!;
  assert.equal(problem.label, "题目");
  assert.equal(problem.question, "练习题干");
});

it("helper errors localize when locale is passed and keep English by default", () => {
  assert.throws(() => parsePoseResponse(null, "s", "zh-CN"), /无法确认当前练习题。你的画作已保留。/);
  assert.throws(() => parsePoseResponse(null, "s"), /Could not confirm the current practice problem/);
  assert.throws(() => exportRaster({ x: 0, y: 0, width: 0, height: 10 }, 1, 50, "zh-CN"), /无法导出绘图边界/);
  assert.throws(() => exportRaster({ x: 0, y: 0, width: 0, height: 10 }, 1, 50), /The drawing bounds cannot be exported/);
  const mapped = localizeError("zh-CN", new Error("Drawing Pad is disabled."));
  assert.equal((mapped as Error).message, "画板已停用。");
  const abort = new DOMException("custom", "AbortError");
  assert.equal(localizeError("zh-CN", abort), abort);
});
