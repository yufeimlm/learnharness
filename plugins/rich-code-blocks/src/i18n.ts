// Self-contained UI copy for the bundled rich code blocks frontend. Locale is
// resolved once per call chain from ctx.locale; no module-wide language state.
const en = {
  "family.chemicalStructures": "Chemical structures",
  "family.musicalNotation": "Musical notation",
  "family.technicalDiagrams": "Technical diagrams",
  "settings.invalid": "Invalid Rich code blocks settings.",
  "settings.unsupportedVersion": "Unsupported Rich code blocks settings version; the saved file has not been changed.",
  "settings.unknownFields": "Unknown Rich code blocks settings fields.",
  "settings.expectedChange": "A family and boolean enabled value are required.",
  "settings.expectedKnownFamily": "A known family and boolean enabled value are required.",
  "error.disabled": "Rich code blocks is disabled.",
  "error.revisionLimit": "Settings revision limit reached.",
  "contract.sourceTooLarge": "{language} source exceeds the {limit} KiB limit.",
  "contract.emptySource": "Empty {language} source.",
  "contract.svgTooLarge": "Rendered SVG exceeds the 2 MiB limit.",
  "render.smilesOneMolecule": "Use one SMILES molecule per block, without prose or reaction notation.",
  "render.abcHeaders": "ABC requires X:, M:, L: and K: headers.",
  "render.abcOneTune": "Use one ABC tune per block.",
  "render.abcNoScore": "ABC did not produce a score.",
  "render.unsupported": "Unsupported code-block language.",
  "render.smilesFailed": "Could not render the chemical structure: {detail}",
  "render.abcFailed": "Could not render the musical notation: {detail}",
  "render.unknownDetail": "unknown rendering error",
  "svg.declarations": "SVG document declarations are not supported.",
  "svg.invalid": "The renderer did not produce a valid SVG.",
  "svg.dimensions": "SVG dimensions are missing or invalid.",
  "svg.cyclic": "Cyclic SVG references are not supported.",
  "svg.referencesTooLarge": "SVG references exceed the 2 MiB expanded output limit.",
  "tex.cancelled": "Rendering cancelled.",
  "tex.queueFull": "The TeX render queue is full (16 waiting jobs).",
  "tex.timeout": "TeX rendering exceeded {seconds} seconds.",
  "tex.invalidWorkerResult": "Invalid TeX worker result.",
  "tex.workerFailed": "The TeX worker failed.",
  "tex.unreadableResult": "The TeX worker returned an unreadable result.",
  "tex.startFailed": "Could not start TeX rendering.",
  "tex.workerResources": "TeX resources must be local plugin assets.",
  "tex.renderFailed": "TeX rendering failed.",
  "tex.compilationFailedBare": "TeX compilation failed.",
  "tex.compilationFailed": "TeX compilation failed: {details}{context}",
  "tex.context": " Line {line}: {source}",
} as const;

export type MessageKey = keyof typeof en;
export type PluginLocale = "en" | "zh-CN";
export type TranslateParams = Record<string, string | number>;
export type Translator = (key: MessageKey, params?: TranslateParams) => string;

const zhCN: Record<MessageKey, string> = {
  "family.chemicalStructures": "化学结构",
  "family.musicalNotation": "乐谱",
  "family.technicalDiagrams": "技术图示",
  "settings.invalid": "富代码块设置无效。",
  "settings.unsupportedVersion": "富代码块设置版本不受支持；已保存的文件未更改。",
  "settings.unknownFields": "富代码块设置包含未知字段。",
  "settings.expectedChange": "需要提供功能类别和布尔类型的启用值。",
  "settings.expectedKnownFamily": "需要提供已知的功能类别和布尔类型的启用值。",
  "error.disabled": "富代码块已停用。",
  "error.revisionLimit": "设置版本已达到上限。",
  "contract.sourceTooLarge": "{language} 源码超过 {limit} KiB 限制。",
  "contract.emptySource": "{language} 源码为空。",
  "contract.svgTooLarge": "渲染的 SVG 超过 2 MiB 限制。",
  "render.smilesOneMolecule": "每个代码块只能包含一个 SMILES 分子，不能包含说明文字或反应式。",
  "render.abcHeaders": "ABC 乐谱需要 X:、M:、L: 和 K: 头字段。",
  "render.abcOneTune": "每个代码块只能包含一首 ABC 乐曲。",
  "render.abcNoScore": "ABC 未能生成乐谱。",
  "render.unsupported": "不支持的代码块语言。",
  "render.smilesFailed": "无法渲染化学结构：{detail}",
  "render.abcFailed": "无法渲染乐谱：{detail}",
  "render.unknownDetail": "未知渲染错误",
  "svg.declarations": "不支持 SVG 文档声明。",
  "svg.invalid": "渲染器未生成有效的 SVG。",
  "svg.dimensions": "SVG 尺寸缺失或无效。",
  "svg.cyclic": "不支持循环的 SVG 引用。",
  "svg.referencesTooLarge": "SVG 引用的展开输出超过 2 MiB 限制。",
  "tex.cancelled": "已取消渲染。",
  "tex.queueFull": "TeX 渲染队列已满（正在等待 16 个任务）。",
  "tex.timeout": "TeX 渲染超过了 {seconds} 秒。",
  "tex.invalidWorkerResult": "TeX worker 返回了无效结果。",
  "tex.workerFailed": "TeX worker 运行失败。",
  "tex.unreadableResult": "TeX worker 返回了无法读取的结果。",
  "tex.startFailed": "无法启动 TeX 渲染。",
  "tex.workerResources": "TeX 资源必须来自本地插件资产。",
  "tex.renderFailed": "TeX 渲染失败。",
  "tex.compilationFailedBare": "TeX 编译失败。",
  "tex.compilationFailed": "TeX 编译失败：{details}{context}",
  "tex.context": " 第 {line} 行：{source}",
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
    [en["settings.invalid"]]: "settings.invalid",
    [en["settings.unsupportedVersion"]]: "settings.unsupportedVersion",
    [en["settings.unknownFields"]]: "settings.unknownFields",
    [en["settings.expectedChange"]]: "settings.expectedChange",
    [en["settings.expectedKnownFamily"]]: "settings.expectedKnownFamily",
    [en["error.disabled"]]: "error.disabled",
    [en["error.revisionLimit"]]: "error.revisionLimit",
  };
  const key = known[raw];
  if (!key) return error;
  return new Error(createTranslator("zh-CN")(key));
}
