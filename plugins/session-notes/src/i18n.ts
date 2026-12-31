// Self-contained UI copy for the bundled Session Notes frontend. Locale is
// chosen per call chain from ctx.locale; no mutable module-wide language state.
const en = {
  "notes.panelTitle": "Notes",
  "notes.openAction": "Open Notes",
  "notes.addSelection": "Add to Notes",
  "notes.editorAria": "Session notes",

  "notes.draft.loadTitle": "Load saved note?",
  "notes.draft.copyTitle": "Copy unsaved draft",
  "notes.draft.loadDescription": "Copy anything you want to keep. Loading the saved note replaces only this unsaved draft; it does not write to the file.",
  "notes.draft.copyDescription": "Clipboard access was unavailable. Select and copy the draft below.",
  "notes.draft.unsavedAria": "Unsaved Markdown draft",
  "notes.draft.replace": "Replace draft with saved note",

  "notes.error.draftCopied": "Draft copied. {message}",
  "notes.error.openFailed": "Could not open notes. {message}",
  "notes.error.saveFailed": "Could not save notes. {message}",
  "notes.error.clipboardUnavailable": "Clipboard unavailable",
  "notes.action.retryLoad": "Retry load",
  "notes.action.retrySave": "Retry save",
  "notes.action.copyDraft": "Copy draft",
  "notes.action.loadSaved": "Load saved note",

  "documents.conflict": "This note changed outside this editor. Your text is still here, but it was not saved.",
  "documents.conflictLoadFailed": "This note changed outside this editor. Your text is still here, but it was not saved. Could not load the saved note: {message}",

  "error.invalidSessionId": "Expected a valid saved session ID.",
  "error.notRegularFile": "The note is not a regular file.",
  "error.disabled": "Session Notes is disabled.",
  "error.savedSessionsOnly": "Notes are only available for saved sessions.",
  "error.invalidSaveInput": "Expected note text and a valid note revision.",
} as const;

export type MessageKey = keyof typeof en;
export type PluginLocale = "en" | "zh-CN";
export type TranslateParams = Record<string, string | number>;
export type Translator = (key: MessageKey, params?: TranslateParams) => string;

const zhCN: Record<MessageKey, string> = {
  "notes.panelTitle": "笔记",
  "notes.openAction": "打开笔记",
  "notes.addSelection": "添加到笔记",
  "notes.editorAria": "会话笔记",

  "notes.draft.loadTitle": "加载已保存的笔记？",
  "notes.draft.copyTitle": "复制未保存的草稿",
  "notes.draft.loadDescription": "请复制你想保留的内容。加载已保存的笔记只会替换当前未保存的草稿，不会写入文件。",
  "notes.draft.copyDescription": "无法访问剪贴板。请选中并复制下方草稿。",
  "notes.draft.unsavedAria": "未保存的 Markdown 草稿",
  "notes.draft.replace": "用已保存的笔记替换草稿",

  "notes.error.draftCopied": "已复制草稿。{message}",
  "notes.error.openFailed": "无法打开笔记。{message}",
  "notes.error.saveFailed": "无法保存笔记。{message}",
  "notes.error.clipboardUnavailable": "无法访问剪贴板",
  "notes.action.retryLoad": "重试加载",
  "notes.action.retrySave": "重试保存",
  "notes.action.copyDraft": "复制草稿",
  "notes.action.loadSaved": "加载已保存的笔记",

  "documents.conflict": "此笔记已在编辑器外发生更改。你的文字仍保留在这里，但尚未保存。",
  "documents.conflictLoadFailed": "此笔记已在编辑器外发生更改。你的文字仍保留在这里，但尚未保存。无法加载已保存的笔记：{message}",

  "error.invalidSessionId": "会话 ID 无效。",
  "error.notRegularFile": "该笔记不是常规文件。",
  "error.disabled": "会话笔记已停用。",
  "error.savedSessionsOnly": "只有已保存的会话才能使用笔记。",
  "error.invalidSaveInput": "笔记文本或版本号无效。",
};

const dictionaries: Record<PluginLocale, Record<MessageKey, string>> = { en, "zh-CN": zhCN };

const errorPatterns: { pattern: RegExp; key: MessageKey }[] = [
  { pattern: /^Expected a valid saved session ID\.$/, key: "error.invalidSessionId" },
  { pattern: /^The note is not a regular file\.$/, key: "error.notRegularFile" },
  { pattern: /^Session Notes is disabled\.$/, key: "error.disabled" },
  { pattern: /^Notes are only available for saved sessions\.$/, key: "error.savedSessionsOnly" },
  { pattern: /^Expected note text and a valid note revision\.$/, key: "error.invalidSaveInput" },
];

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

/** Backend RPCs carry canonical English; convert only known diagnostics for display. */
export function translateError(locale: unknown, error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (normalizeLocale(locale) !== "zh-CN") return raw;
  for (const { pattern, key } of errorPatterns) {
    if (pattern.test(raw)) return interpolate(zhCN[key]);
  }
  return raw;
}
