import assert from "node:assert/strict";
import { test } from "node:test";
import { EditorState } from "@codemirror/state";
import { syntaxDiagnostics } from "../src/diagnostics.ts";
import { findLanguage } from "../src/editor.ts";
import { createTranslator, normalizeLocale, translateTestMessage } from "../src/i18n.ts";
import { testResultBadge } from "../src/result-view.ts";

test("locale falls back to English unless the exact Chinese locale is active", () => {
  assert.equal(normalizeLocale("zh-CN"), "zh-CN");
  for (const value of [undefined, null, "en", "zh", "zh-cn", "ZH-CN", 1]) assert.equal(normalizeLocale(value), "en");
  assert.equal(createTranslator(undefined)("editor.plainText"), "Plain text");
  assert.equal(createTranslator("zh-cn")("editor.plainText"), "Plain text");
  assert.equal(createTranslator("zh-CN")("editor.plainText"), "纯文本");
});

test("Chinese templates interpolate and preserve missing placeholders", () => {
  const t = createTranslator("zh-CN");
  assert.equal(t("runner.signal", { signal: "SIGKILL" }), "测试进程被信号 SIGKILL 终止");
  assert.equal(t("runner.launchFailed", { detail: "ENOENT" }), "无法启动测试进程：ENOENT");
  assert.equal(t("runner.launchFailed"), "无法启动测试进程：{detail}");
});

test("syntax diagnostics follow the display locale without changing their range or severity", async () => {
  const support = await findLanguage("JavaScript")!.load();
  const state = EditorState.create({ doc: "const value = ;", extensions: [support.language] });
  const english = syntaxDiagnostics(state);
  const chinese = syntaxDiagnostics(state, "zh-CN");
  assert.ok(english.length > 0);
  assert.ok(english.every(diagnostic => diagnostic.message === "Syntax problem."));
  assert.deepEqual(chinese.map(({ from, to, severity }) => ({ from, to, severity })), english.map(({ from, to, severity }) => ({ from, to, severity })));
  assert.ok(chinese.every(diagnostic => diagnostic.message === "语法有问题。"));
});

test("result badges and known saved runner messages localize only at display", () => {
  assert.deepEqual(testResultBadge({ status: "passed" } as never), { text: "Tests passed", color: "var(--lh-success)" });
  assert.deepEqual(testResultBadge({ status: "passed" } as never, "zh-CN"), { text: "测试通过", color: "var(--lh-success)" });
  assert.equal(testResultBadge({ status: "failed" } as never, "zh-CN").text, "测试未通过");
  assert.equal(testResultBadge({ status: "error" } as never, "zh-CN").text, "无法运行测试");
  assert.equal(translateTestMessage("zh-CN", "Could not launch test process: missing runtime"), "无法启动测试进程：missing runtime");
  assert.equal(translateTestMessage("zh-CN", "Test process exceeded the 30 second timeout"), "测试进程超过了 30 秒时限");
  assert.equal(translateTestMessage("zh-CN", "Test process terminated by signal SIGTERM"), "测试进程被信号 SIGTERM 终止");
  assert.equal(translateTestMessage("zh-CN", "Test process exited without an exit code"), "测试进程退出时没有退出码");
  assert.equal(translateTestMessage("zh-CN", "Saved test result is unavailable."), "无法读取已保存的测试结果。");
  assert.equal(translateTestMessage("zh-CN", "Custom host failure"), "Custom host failure");
  assert.equal(translateTestMessage("en", "Test process exceeded the 30 second timeout"), "Test process exceeded the 30 second timeout");
});
