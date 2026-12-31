import type { PluginFrontendContext, PluginSettingsSchema, PluginWidgetHandle } from "learnharness-plugin-api";
import { FAMILIES, familyLabel, LANGUAGES, parseSettings, type Family, type Settings } from "./contract.ts";
import { RenderService } from "./render.ts";
import { localizeError, normalizeLocale } from "./i18n.ts";

export async function activate(ctx: PluginFrontendContext): Promise<() => void> {
  const locale = normalizeLocale((ctx as PluginFrontendContext & { readonly locale?: unknown }).locale);
  const rendering = new RenderService(locale);
  let current: Settings | undefined;
  let registration: PluginWidgetHandle<PluginSettingsSchema> | undefined;
  const renderers = new Map<Family, () => void>();
  const subscriptions: (() => void)[] = [];
  let disposed = false;
  let resync: Promise<void> = Promise.resolve();
  const rows = (settings: Settings): PluginSettingsSchema["rows"] => FAMILIES.map(family => ({
    key: family, type: "toggle" as const, label: familyLabel(family, locale), value: settings[family],
    async onChange(enabled: boolean) {
      try {
        const accepted = await ctx.call("set-family", { family, enabled });
        if (!disposed && !ctx.signal.aborted) apply(accepted);
      } catch (error) { throw localizeError(locale, error); }
    },
  }));
  function apply(value: unknown): void {
    if (disposed || ctx.signal.aborted) return;
    const next = parseSettings(value, locale);
    if (current && next.revision <= current.revision) return;
    const familiesChanged = !current || FAMILIES.some(family => current![family] !== next[family]);
    current = next;
    for (const family of FAMILIES) {
      const unregister = renderers.get(family);
      if (next[family] && !unregister) renderers.set(family, ctx.registerCodeBlock({
        language: LANGUAGES[family], mount: (container, block) => rendering.mount(container, block),
      }));
      else if (!next[family] && unregister) { unregister(); renderers.delete(family); }
    }
    if (!next.technicalDiagrams) rendering.stopTex();
    if (familiesChanged) rendering.clearCache();
    if (registration) registration.update({ rows: rows(next) });
    else registration = ctx.registerSettings({ rows: rows(next) });
  }
  function refresh(): Promise<void> {
    // A reconnect needs a fresh read after any older in-flight snapshot, not a
    // join to a read captured before notifications were lost. No standing polling.
    const task = resync.catch(() => {}).then(async () => {
      if (!disposed && !ctx.signal.aborted) {
        try { apply(await ctx.call("get-settings")); }
        catch (error) { throw localizeError(locale, error); }
      }
    });
    resync = task;
    return task;
  }
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    subscriptions.splice(0).forEach(unsubscribe => unsubscribe());
    renderers.forEach(unregister => unregister()); renderers.clear();
    registration?.dispose(); rendering.dispose();
  };
  ctx.cleanup(dispose);
  subscriptions.push(ctx.onNotification(event => {
    if (event.topic === "settings-changed") apply(event.data);
  }));
  subscriptions.push(ctx.onResync(() => {
    void refresh().catch(error => { if (!disposed) console.error("Rich code blocks settings resync failed; retaining the last accepted settings.", error); });
  }));
  try { await refresh(); }
  catch (error) { dispose(); throw error; }
  return dispose;
}
