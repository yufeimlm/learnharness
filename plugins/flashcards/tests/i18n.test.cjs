const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { buildSync } = require('esbuild');
const { fixture, flush, createDocument } = require('./ui-fixture.cjs');

const source = buildSync({ entryPoints: [path.join(__dirname, '../src/main.js')], bundle: true, platform: 'browser', format: 'esm', write: false }).outputFiles[0].text;
const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');

async function setup(locale) {
  const document = createDocument();
  const { activate } = await import(moduleUrl);
  const h = fixture(document);
  if (locale !== undefined) h.ctx.locale = locale;
  activate(h.ctx);
  h.mount();
  await flush();
  return h;
}

const allRows = rows => rows.flatMap(row => [row, ...allRows(row.children || [])]);
const tree = h => h.handles.find(handle => handle.kind === 'tree' && !handle.disposed);
const row = (h, key) => {
  const value = allRows(tree(h).props.rows).find(item => item.key === key);
  assert.ok(value, `Missing row: ${key}`);
  return value;
};
const rowNode = (h, key) => {
  const node = [...h.app.querySelectorAll('[data-fixture-row]')].find(item => item.dataset.fixtureRow === key);
  assert.ok(node, `Row not mounted: ${key}`);
  return node;
};
function openAll(h) {
  for (const item of allRows(tree(h).props.rows)) if (item.disclosure && !item.disclosure.expanded) item.disclosure.onChange(true);
}
function click(root, name) {
  const button = [...root.querySelectorAll('button')].find(node => (node.getAttribute('aria-label') || node.textContent) === name);
  assert.ok(button, `Missing button: ${name}`);
  assert.equal(button.disabled, false, `Disabled button: ${name}`);
  button.click();
}
const emptyState = h => h.app.querySelector('.fc-tree > p.fc-muted');
const settingsRow = (h, key) => {
  const handle = h.handles.find(item => item.kind === 'rows' && !item.disposed && item.props.rows.some(row => row.key === key));
  assert.ok(handle, `Missing settings row: ${key}`);
  return handle.props.rows.find(row => row.key === key);
};
function searchFor(h, value) {
  const search = h.app.querySelector('input[type=search]');
  search.value = value;
  search.dispatchEvent(new document.defaultView.Event('input'));
  return search;
}

test('translator keeps English defaults, supports interpolation, and localizes known RPC errors', async () => {
  const { normalizeLocale, createTranslator, translateError } = await import('../src/i18n.js');
  assert.equal(normalizeLocale(undefined), 'en');
  assert.equal(normalizeLocale('zh'), 'en');
  assert.equal(normalizeLocale('zh-CN'), 'zh-CN');
  assert.equal(createTranslator('en')('main.batchProgress', { status: 'completed', completed: 2, total: 2, added: 3 }),
    'Generation: completed · 2/2 chunks · 3 cues added');
  assert.equal(createTranslator('zh-CN')('main.batchProgress', { status: '运行中', completed: 1, total: 2, added: 3 }),
    '生成：运行中 · 1/2 个分块 · 已新增 3 张卡片');
  assert.equal(createTranslator('zh-CN')('tree.select', { label: 'Fact one' }), '选择“Fact one”');
  assert.equal(translateError('en', new Error('Deck not found.')), 'Deck not found.');
  assert.equal(translateError('zh-CN', new Error('Deck not found.')), '未找到牌组。');
  assert.equal(translateError('zh-CN', new Error('Selected proposition is no longer in the graph: p1')),
    '所选知识点已不在知识图谱中：p1');
  assert.equal(translateError('zh-CN', new Error('External failure')), 'External failure');
});

test('zh-CN localizes registered names, library, dashboard, dialogs, settings and review controls without changing protocol values', async () => {
  const h = await setup('zh-CN');
  try {
    const action = h.registrations.find(item => item.id === 'open');
    assert.equal(action.name, '闪卡');
    assert.equal(tree(h).props.label, '闪卡库');
    assert.equal(tree(h).props.header, '名称');
    assert.deepEqual(tree(h).props.columns.map(column => column.header), ['知识点', '待复习', '今日新卡']);
    assert.equal(h.app.querySelector('.fc-deck-panel').getAttribute('aria-label'), '牌组');
    const search = h.app.querySelector('input[type=search]');
    assert.equal(search.placeholder, '搜索牌组、知识点和卡片');
    assert.equal(search.getAttribute('aria-label'), '搜索闪卡');
    assert.ok(h.app.textContent.includes('间隔重复'));
    assert.ok(h.app.textContent.includes('当前状态'));
    assert.ok(h.app.textContent.includes('计划到期'));
    assert.ok(h.app.textContent.includes('计划复习'));
    assert.equal(h.app.querySelector('.fc-chart-svg').getAttribute('aria-label').startsWith('计划到期：'), true);
    assert.equal(h.app.querySelector('.fc-state-segment').title, '新卡：0');

    openAll(h);
    assert.equal(tree(h).props.rows[0].disclosure.label, '展开或收起“Notes”');
    assert.equal(row(h, 'deck:d1').selection.label, '选择“Notes”');
    assert.equal(rowNode(h, 'deck:d1:p:p1').querySelector('.fc-tree-label').title, 'A useful statement');
    assert.ok(rowNode(h, 'deck:d1:p:p1').textContent.includes('1 张卡片'));
    assert.equal(h.app.querySelector('.fc-tree-more button').getAttribute('aria-label'), '新建卡片');
    const deckControlLabels = [...rowNode(h, 'deck:d1').querySelectorAll('button')]
      .map(node => node.getAttribute('aria-label') || node.textContent);
    assert.ok(deckControlLabels.includes('复习'));
    assert.ok(deckControlLabels.includes('新建卡片'));
    assert.ok(deckControlLabels.includes('牌组操作'));
    const cueMenu = rowNode(h, 'deck:d1:p:p1:cue:c1').querySelector('.fc-tree-more button');
    assert.equal(cueMenu.getAttribute('aria-label'), '卡片操作');

    click(rowNode(h, 'deck:d2'), '新建卡片');
    const dialog = document.querySelector('[role=dialog]');
    assert.equal(dialog.getAttribute('aria-label'), '新建卡片');
    assert.deepEqual([...dialog.querySelectorAll('.fc-label')].map(node => node.textContent), ['名称', '问题（Markdown）', '答案（Markdown）']);
    assert.ok([...dialog.querySelectorAll('button')].some(node => node.textContent === '保存'));
    assert.ok([...dialog.querySelectorAll('button')].some(node => node.textContent === '取消'));
    click(dialog, '取消');
    await flush();

    searchFor(h, 'does-not-exist');
    assert.equal(emptyState(h).textContent, '没有匹配的闪卡。');
    searchFor(h, '');

    h.mountSettings();
    await flush();
    assert.equal(settingsRow(h, 'retention').label, '期望记忆保持率（%）');
    assert.equal(settingsRow(h, 'learningSteps').label, '学习步骤（分钟）');
    assert.equal(settingsRow(h, 'relearningSteps').label, '重学步骤（分钟）');
    assert.equal(settingsRow(h, 'dayStart').label, '每日开始时间（小时）');
    assert.equal(settingsRow(h, 'chunkBudget').label, '生成分块预算（预估 token 数）');
    assert.equal(settingsRow(h, 'followCheapSlot').label, '模型');
    assert.equal(settingsRow(h, 'followCheapSlot').description, '跟随低成本槽位');
    await assert.rejects(settingsRow(h, 'learningSteps').onChange('not-minutes'), /请使用整数分钟/);
    h.unmountSettings();

    h.state.batch = { id: 'b1', status: 'running', chunks: [], added: 0, completed: 0, total: 1, failedTargetIds: [] };
    h.state.revision++;
    h.notify();
    await flush();
    assert.ok(h.app.textContent.includes('生成：运行中 · 0/1 个分块 · 已新增 0 张卡片'));
    assert.ok([...h.app.querySelectorAll('button')].some(node => node.textContent === '取消生成'));

    click(h.app, '复习全部');
    await flush();
    const surface = h.handles.findLast(handle => handle.kind === 'surface' && !handle.disposed);
    assert.ok(surface);
    assert.equal(surface.container.querySelector('.fc-review-stage').getAttribute('aria-label'), '闪卡复习');
    assert.ok(surface.container.textContent.includes('1 张待复习'));
    click(surface.container, '显示答案');
    await flush();
    assert.equal(surface.container.querySelector('.fc-review-title').textContent, 'Fact one');
    const ratingLabels = [...surface.container.querySelectorAll('.fc-rating button')].map(node => node.textContent);
    assert.deepEqual(ratingLabels, ['重来 · 1 分钟', '困难 · 5 分钟', '良好 · 10 分钟', '简单 · 1 天']);
  } finally { h.dispose(); }
});

test('zh-CN localizes practice, collection labels and completion copy while preserving user content', async () => {
  const h = await setup('zh-CN');
  try {
    openAll(h);
    h.state.propositions[0].cues.push({ id: 'c2', question: 'Second cue', answer: 'Second answer' });
    h.state.propositions[0].cues.push({ id: 'c3', question: 'Third cue', answer: 'Third answer' });
    h.state.revision++;
    h.notify();
    await flush();
    openAll(h);
    assert.equal(row(h, 'deck:d1').selection.label, '选择“Notes”');
    const metadata = rowNode(h, 'deck:d1:p:p1').querySelector('.fc-tree-metadata');
    assert.equal(metadata.textContent, '3 张卡片');

    searchFor(h, 'does-not-exist');
    assert.equal(emptyState(h).textContent, '没有匹配的闪卡。');
    searchFor(h, '');

    click(h.app, '练习全部');
    await flush();
    const surface = h.handles.findLast(handle => handle.kind === 'surface' && !handle.disposed);
    assert.ok(surface);
    assert.equal(surface.container.querySelector('.fc-review-stage').getAttribute('aria-label'), '闪卡练习');
    assert.equal(surface.container.querySelector('.fc-practice-note').textContent, '练习模式不会更改你的复习计划。');
    assert.equal(surface.container.querySelector('.fc-review-remaining').textContent, '还剩 2 张卡片');
    click(surface.container, '显示答案');
    assert.equal(surface.container.querySelector('.fc-review-title').textContent, 'Fact one');
    assert.equal(surface.container.querySelector('.fc-review-card').textContent.includes('SECRET ANSWER'), true);
    click(surface.container, '下一张');
    assert.equal(surface.container.querySelector('.fc-review-remaining').textContent, '还剩 1 张卡片');
    click(surface.container, '显示答案');
    click(surface.container, '下一张');
    assert.equal(surface.container.querySelector('.fc-review-remaining').textContent, '还剩 0 张卡片');
    click(surface.container, '显示答案');
    click(surface.container, '下一张');
    assert.equal(surface.container.querySelector('.fc-review-footer').textContent, '练习完成。');
  } finally { h.dispose(); }
});
