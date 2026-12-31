// Self-contained UI copy for the bundled Drawing Pad frontend. Locale is
// resolved once per call chain from ctx.locale; no module-wide language state.
const en = {
  "surface.requiresSession": "Drawing Pad requires a session view.",
  "surface.missingViewContext": "This LearnHarness build does not expose the session view context required by Drawing Pad.",
  "surface.title": "Drawing pad",
  "action.draw": "Draw",
  "action.drawUnsent": "Draw (unsent)",
  "action.undo": "Undo drawing",
  "action.toggleTools": "Toggle pen/eraser",
  "action.hand": "Hand",
  "action.zoomOut": "Zoom drawing out",
  "action.zoomIn": "Zoom drawing in",
  "action.zoomReset": "Reset drawing zoom",
  "settings.darkInk": "Dark mode ink color",
  "settings.lightInk": "Light mode ink color",
  "settings.inkDescription": "Six-digit hex color. Recolors all unsent ink when this app theme mode is active.",
  "settings.imageScale": "Image scale",
  "settings.imageScaleDescription": "Export percentage (default 50%). Applied before the fixed 2000 × 2000 pixel cap. Does not change the drawing surface.",
  "settings.showQuestion": "Show question",
  "settings.showQuestionDescription": "Show the question on the drawing pad and include it in the image you send. Off by default.",
  "settings.imageScaleInvalid": "Enter a percentage greater than 0 and at most 100.",
  "settings.colorInvalid": "Use a six-digit hex color, for example #facc15.",
  "settings.expectedShowQuestion": "Expected a showQuestion setting.",
  "settings.expectedImageScale": "Expected an imageScale setting.",
  "settings.invalid": "Invalid Drawing Pad settings.",
  "settings.invalidRevision": "Invalid Drawing Pad settings revision.",
  "settings.invalidQuestion": "Invalid Drawing Pad question setting.",
  "settings.expectedColor": "Expected exactly one darkInkColor or lightInkColor setting.",
  "error.disabled": "Drawing Pad is disabled.",
  "error.invalidSession": "Expected a valid sessionId.",
  "error.revisionLimit": "Settings revision limit reached.",
  "error.capturedReset": "The captured drawing sheet was reset. Review the current input and submit again.",
  "sheet.viewportAria": "Drawing sheet",
  "sheet.referenceAlt": "Frozen question reference",
  "sheet.canvasAria": "Draw with a mouse or pen; pan with Hand or a right mouse drag",
  "sheet.zoomGroup": "Zoom",
  "sheet.toolsSelected": "Drawing tools. {tool} selected.",
  "sheet.tool.pen": "Pen",
  "sheet.tool.eraser": "Eraser",
  "sheet.tool.hand": "Hand",
  "sheet.undo": "Undo",
  "sheet.clear": "Clear",
  "sheet.zoomOut": "Zoom out",
  "sheet.zoomIn": "Zoom in",
  "sheet.resetZoomTitle": "Reset zoom to 100%",
  "sheet.preparing": "Preparing drawing sheet…",
  "sheet.preparingQuestion": "Preparing the question…",
  "sheet.prepareQuestionFailed": "Could not prepare the question.{detail} Turn Show question off and on to try again.",
  "sheet.canvasCreate": "Could not create the drawing canvas.",
  "reference.problem": "Problem",
  "reference.probe": "Probe",
  "reference.recall": "Recall",
  "reference.prediction": "Prediction",
  "reference.check": "Check",
  "reference.explain": "Explain",
  "reference.question": "Question",
  "reference.selectAll": " · select all that apply",
  "reference.dontKnow": "I don't know",
  "reference.other": "Other…",
  "capture.readCanvas": "Could not read the drawing canvas.",
  "capture.sheetNotVisible": "The drawing sheet is not visible.",
  "capture.unavailable": "Drawing is unavailable in this browser.",
  "capture.referenceNotVisible": "The question reference is not visible.",
  "capture.incompleteReference": "Could not capture the complete question reference.",
  "capture.noInk": "No visible ink could be captured. Your drawing has been kept.",
  "capture.noInkAtResolution": "No visible ink could be captured at the export resolution. Your drawing has been kept.",
  "capture.exportFailed": "Could not export your drawing. Your drawing has been kept.",
  "capture.encodeFailed": "Could not encode your drawing. Your drawing has been kept.",
  "fonts.encodeFailed": "Could not encode a reference font.",
  "fonts.readFailed": "Could not read a reference font.",
  "fonts.stylesheetFailed": "Could not inspect the font stylesheet {source}.",
  "fonts.inline": "(inline)",
  "fonts.loadFailed": "Could not load a reference font ({status}).",
  "fonts.empty": "A reference font was empty.",
  "geometry.exportBounds": "The drawing bounds cannot be exported. Your drawing has been kept.",
  "poses.confirmFailed": "Could not confirm the current practice problem. Your drawing has been kept.",
} as const;

export type MessageKey = keyof typeof en;
export type PluginLocale = "en" | "zh-CN";
export type TranslateParams = Record<string, string | number>;
export type Translator = (key: MessageKey, params?: TranslateParams) => string;

const zhCN: Record<MessageKey, string> = {
  "surface.requiresSession": "画板需要会话视图。",
  "surface.missingViewContext": "此 LearnHarness 版本未提供画板所需的会话视图上下文。",
  "surface.title": "画板",
  "action.draw": "画图",
  "action.drawUnsent": "画图（未发送）",
  "action.undo": "撤销绘图",
  "action.toggleTools": "切换画笔/橡皮擦",
  "action.hand": "抓手",
  "action.zoomOut": "缩小绘图",
  "action.zoomIn": "放大绘图",
  "action.zoomReset": "重置绘图缩放",
  "settings.darkInk": "深色模式笔迹颜色",
  "settings.lightInk": "浅色模式笔迹颜色",
  "settings.inkDescription": "六位十六进制颜色。当应用使用对应主题模式时，重新着色所有尚未发送的笔迹。",
  "settings.imageScale": "图片缩放",
  "settings.imageScaleDescription": "导出百分比（默认 50%）。先按此比例缩放，再受固定的 2000 × 2000 像素上限限制。不会改变绘图区域。",
  "settings.showQuestion": "显示题目",
  "settings.showQuestionDescription": "在画板上显示题目，并将题目包含在发送的图片中。默认关闭。",
  "settings.imageScaleInvalid": "请输入大于 0 且不超过 100 的百分比。",
  "settings.colorInvalid": "请使用六位十六进制颜色，例如 #facc15。",
  "settings.expectedShowQuestion": "显示题目设置无效。",
  "settings.expectedImageScale": "图片缩放设置无效。",
  "settings.invalid": "画板设置无效。",
  "settings.invalidRevision": "画板设置版本无效。",
  "settings.invalidQuestion": "画板题目设置无效。",
  "settings.expectedColor": "只能指定一个深色或浅色模式笔迹颜色。",
  "error.disabled": "画板已停用。",
  "error.invalidSession": "会话 ID 无效。",
  "error.revisionLimit": "设置版本已达到上限。",
  "error.capturedReset": "已捕获的画板已被重置。请检查当前输入后重新提交。",
  "sheet.viewportAria": "画板",
  "sheet.referenceAlt": "冻结的题目参考",
  "sheet.canvasAria": "用鼠标或触控笔绘制；使用抓手工具或按住鼠标右键拖动来平移",
  "sheet.zoomGroup": "缩放",
  "sheet.toolsSelected": "绘图工具。当前选中：{tool}。",
  "sheet.tool.pen": "画笔",
  "sheet.tool.eraser": "橡皮擦",
  "sheet.tool.hand": "抓手",
  "sheet.undo": "撤销",
  "sheet.clear": "清空",
  "sheet.zoomOut": "缩小",
  "sheet.zoomIn": "放大",
  "sheet.resetZoomTitle": "将缩放重置为 100%",
  "sheet.preparing": "正在准备画板…",
  "sheet.preparingQuestion": "正在准备题目…",
  "sheet.prepareQuestionFailed": "无法准备题目。{detail}请关闭并重新打开“显示题目”后重试。",
  "sheet.canvasCreate": "无法创建绘图画布。",
  "reference.problem": "题目",
  "reference.probe": "探究题",
  "reference.recall": "回忆题",
  "reference.prediction": "预测题",
  "reference.check": "检测题",
  "reference.explain": "解释题",
  "reference.question": "问题",
  "reference.selectAll": " · 多选",
  "reference.dontKnow": "我不知道",
  "reference.other": "其他…",
  "capture.readCanvas": "无法读取绘图画布。",
  "capture.sheetNotVisible": "画板当前不可见。",
  "capture.unavailable": "此浏览器无法使用绘图功能。",
  "capture.referenceNotVisible": "题目参考当前不可见。",
  "capture.incompleteReference": "无法完整截取题目参考。",
  "capture.noInk": "没有可截取的可见笔迹。你的画作已保留。",
  "capture.noInkAtResolution": "在导出分辨率下没有可截取的可见笔迹。你的画作已保留。",
  "capture.exportFailed": "无法导出你的画作。你的画作已保留。",
  "capture.encodeFailed": "无法编码你的画作。你的画作已保留。",
  "fonts.encodeFailed": "无法编码题目参考所用的字体。",
  "fonts.readFailed": "无法读取题目参考所用的字体。",
  "fonts.stylesheetFailed": "无法检查字体样式表 {source}。",
  "fonts.inline": "（内联）",
  "fonts.loadFailed": "无法加载题目参考所用的字体（HTTP {status}）。",
  "fonts.empty": "题目参考所用的字体文件为空。",
  "geometry.exportBounds": "无法导出绘图边界。你的画作已保留。",
  "poses.confirmFailed": "无法确认当前练习题。你的画作已保留。",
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

/** Backend RPC errors remain canonical English; localize only known fixed messages for display. */
export function localizeError(locale: unknown, error: unknown): unknown {
  if (normalizeLocale(locale) !== "zh-CN" || (error && typeof error === "object" && "name" in error && error.name === "AbortError")) return error;
  const raw = error instanceof Error ? error.message : String(error);
  const known: Partial<Record<string, MessageKey>> = {
    [en["error.disabled"]]: "error.disabled",
    [en["error.invalidSession"]]: "error.invalidSession",
    [en["error.revisionLimit"]]: "error.revisionLimit",
    [en["settings.imageScaleInvalid"]]: "settings.imageScaleInvalid",
    [en["settings.colorInvalid"]]: "settings.colorInvalid",
    [en["settings.expectedShowQuestion"]]: "settings.expectedShowQuestion",
    [en["settings.expectedImageScale"]]: "settings.expectedImageScale",
    [en["settings.invalid"]]: "settings.invalid",
    [en["settings.invalidRevision"]]: "settings.invalidRevision",
    [en["settings.invalidQuestion"]]: "settings.invalidQuestion",
    [en["settings.expectedColor"]]: "settings.expectedColor",
    [en["error.capturedReset"]]: "error.capturedReset",
  };
  const key = known[raw];
  if (!key) return error;
  return new Error(createTranslator("zh-CN")(key));
}
