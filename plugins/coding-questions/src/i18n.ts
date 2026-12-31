// Self-contained UI copy for the bundled coding questions frontend. Locale is
// resolved once per call chain from ctx.locale; no module-wide language state.
const en = {
  "editor.codeAnswer": "Code answer",
  "editor.submittedCode": "Submitted code",
  "editor.plainText": "Plain text",
  "editor.loadingHighlighting": "Loading highlighting…",
  "diagnostics.syntaxProblem": "Syntax problem.",
  "result.testsPassed": "Tests passed",
  "result.testsFailed": "Tests failed",
  "result.couldNotRun": "Could not run tests",
  "result.testOutput": "Test output",
  "result.hideTestOutput": "Hide test output",
  "result.stdout": "Stdout",
  "result.stderr": "Stderr",
  "result.outputTruncated": "{label} truncated at 64 KiB.",
  "result.savedUnavailable": "Saved test result is unavailable.",
  "solution.show": "Model solution",
  "solution.hide": "Hide model solution",
  "runner.launchFailed": "Could not launch test process: {detail}",
  "runner.timeout": "Test process exceeded the 30 second timeout",
  "runner.signal": "Test process terminated by signal {signal}",
  "runner.noExitCode": "Test process exited without an exit code",
} as const;

export type MessageKey = keyof typeof en;
export type PluginLocale = "en" | "zh-CN";
export type TranslateParams = Record<string, string | number>;
export type Translator = (key: MessageKey, params?: TranslateParams) => string;

const zhCN: Record<MessageKey, string> = {
  "editor.codeAnswer": "代码答案",
  "editor.submittedCode": "已提交代码",
  "editor.plainText": "纯文本",
  "editor.loadingHighlighting": "正在加载语法高亮…",
  "diagnostics.syntaxProblem": "语法有问题。",
  "result.testsPassed": "测试通过",
  "result.testsFailed": "测试未通过",
  "result.couldNotRun": "无法运行测试",
  "result.testOutput": "测试输出",
  "result.hideTestOutput": "收起测试输出",
  "result.stdout": "标准输出",
  "result.stderr": "标准错误",
  "result.outputTruncated": "{label}已在 64 KiB 处截断。",
  "result.savedUnavailable": "无法读取已保存的测试结果。",
  "solution.show": "参考答案",
  "solution.hide": "收起参考答案",
  "runner.launchFailed": "无法启动测试进程：{detail}",
  "runner.timeout": "测试进程超过了 30 秒时限",
  "runner.signal": "测试进程被信号 {signal} 终止",
  "runner.noExitCode": "测试进程退出时没有退出码",
};

const dictionaries: Record<PluginLocale, Record<MessageKey, string>> = { en, "zh-CN": zhCN };

function interpolate(template: string, params?: TranslateParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : match);
}

/** Old fake contexts may omit locale; only the exact Chinese locale activates zh-CN. */
export function normalizeLocale(locale: unknown): PluginLocale {
  return locale === "zh-CN" ? "zh-CN" : "en";
}

export function createTranslator(locale: unknown): Translator {
  const active = normalizeLocale(locale);
  return (key, params) => interpolate(dictionaries[active][key] ?? en[key], params);
}

/** Runner messages are stored as canonical English; localize only known fixed ones. */
export function translateTestMessage(locale: unknown, message: string): string {
  if (normalizeLocale(locale) !== "zh-CN") return message;
  const t = createTranslator("zh-CN");
  if (message === en["result.savedUnavailable"]) return t("result.savedUnavailable");
  if (message === en["runner.timeout"]) return t("runner.timeout");
  if (message === en["runner.noExitCode"]) return t("runner.noExitCode");
  const launch = /^Could not launch test process: ([\s\S]*)$/.exec(message);
  if (launch) return t("runner.launchFailed", { detail: launch[1]! });
  const signal = /^Test process terminated by signal ([\s\S]+)$/.exec(message);
  if (signal) return t("runner.signal", { signal: signal[1]! });
  return message;
}
