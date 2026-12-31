import assert from "node:assert/strict";
import { test } from "node:test";
import { createDocuments, type DocumentState } from "../src/documents.ts";
import { createTranslator, normalizeLocale, translateError } from "../src/i18n.ts";
import { activate } from "../src/main.ts";
import type { NoteSnapshot, SaveResult } from "../src/storage.ts";

const turn = () => new Promise(resolve => setImmediate(resolve));

function fixture(translator = createTranslator("en")) {
  const scope = new AbortController();
  let saveResult: SaveResult = { status: "conflict" };
  let readError: Error | null = null;
  const open = createDocuments({
    async read(): Promise<NoteSnapshot> {
      if (readError) throw readError;
      return { text: "saved", revision: "r0" };
    },
    async save(): Promise<SaveResult> { return saveResult; },
  }, scope.signal, (run) => { run(); return () => {}; }, undefined, translator);
  const note = open("teach");
  let state!: DocumentState;
  const close = note.observe(next => { state = next; });
  return {
    note, close, state: () => state,
    failRead(error: Error) { readError = error; },
    succeedSave() { saveResult = { status: "saved", revision: "r1" }; },
  };
}

test("translator keeps English defaults, supports interpolation and exact locale matching", () => {
  assert.equal(normalizeLocale(undefined), "en");
  assert.equal(normalizeLocale("zh"), "en");
  assert.equal(normalizeLocale("zh-CN"), "zh-CN");
  assert.equal(createTranslator("en")("notes.error.openFailed", { message: "disk full" }), "Could not open notes. disk full");
  assert.equal(createTranslator("zh-CN")("notes.error.openFailed", { message: "disk full" }), "无法打开笔记。disk full");
  assert.equal(createTranslator("zh-CN")("notes.openAction"), "打开笔记");
  assert.equal(createTranslator("zh-CN")("notes.addSelection"), "添加到笔记");
  assert.equal(createTranslator("zh-CN")("notes.editorAria"), "会话笔记");
});

test("known backend diagnostics translate only for zh-CN display", () => {
  assert.equal(translateError("en", new Error("The note is not a regular file.")), "The note is not a regular file.");
  assert.equal(translateError("zh-CN", new Error("The note is not a regular file.")), "该笔记不是常规文件。");
  assert.equal(translateError("zh-CN", new Error("Notes are only available for saved sessions.")), "只有已保存的会话才能使用笔记。");
  assert.equal(translateError("zh-CN", new Error("Unexpected disk failure")), "Unexpected disk failure");
});

test("conflict and load-failure messages follow the supplied translator and keep English when omitted", async () => {
  const zh = fixture(createTranslator("zh-CN"));
  await turn();
  zh.note.edit("draft");
  await assert.rejects(zh.note.flush(), /此笔记已在编辑器外发生更改/);
  assert.equal(zh.state().error?.kind, "conflict");
  assert.equal(zh.state().error?.message, "此笔记已在编辑器外发生更改。你的文字仍保留在这里，但尚未保存。");
  zh.failRead(new Error("disk read failed"));
  await zh.note.loadSaved("draft");
  assert.equal(zh.state().error?.message,
    "此笔记已在编辑器外发生更改。你的文字仍保留在这里，但尚未保存。无法加载已保存的笔记：disk read failed");
  zh.close();

  const en = fixture();
  await turn();
  en.note.edit("draft");
  await assert.rejects(en.note.flush(), /This note changed outside this editor/);
  assert.equal(en.state().error?.message, "This note changed outside this editor. Your text is still here, but it was not saved.");
  en.failRead(new Error("disk read failed"));
  await en.note.loadSaved("draft");
  assert.equal(en.state().error?.message,
    "This note changed outside this editor. Your text is still here, but it was not saved. Could not load the saved note: disk read failed");
  en.close();
});

test("activation localizes panel, action and selection-action names while preserving IDs", async () => {
  const savedWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const savedDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const fakeWindow = new EventTarget();
  const fakeDocument = new EventTarget();
  Object.defineProperty(fakeDocument, "visibilityState", { value: "visible" });
  Object.defineProperty(globalThis, "window", { value: fakeWindow, configurable: true, writable: true });
  Object.defineProperty(globalThis, "document", { value: fakeDocument, configurable: true, writable: true });
  try {
    const controller = new AbortController();
    const registered: Record<string, { id: string; name?: string; title?: string }> = {};
    const ctx = {
      locale: "zh-CN",
      signal: controller.signal,
      cleanup() {},
      call: async () => ({}),
      registerSidePanel(definition: { id: string; title: string }) {
        registered.panel = definition;
        return { open() {} };
      },
      registerAction(definition: { id: string; name: string }) {
        registered.action = definition;
        return () => {};
      },
      placeAction() { return () => {}; },
      registerSelectionAction(definition: { id: string; name: string }) {
        registered.selection = definition;
        return () => {};
      },
    } as unknown as Parameters<typeof activate>[0];
    activate(ctx);
    assert.deepEqual(
      [registered.panel?.id, registered.panel?.title, registered.action?.id, registered.action?.name, registered.selection?.id, registered.selection?.name],
      ["notes", "笔记", "open-notes", "打开笔记", "add-to-notes", "添加到笔记"],
    );
    controller.abort();
  } finally {
    if (savedWindow) Object.defineProperty(globalThis, "window", savedWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (savedDocument) Object.defineProperty(globalThis, "document", savedDocument);
    else Reflect.deleteProperty(globalThis, "document");
  }
});
