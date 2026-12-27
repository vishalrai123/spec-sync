import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { declarations } from '../scripts/declarations.mjs';
import { drift, load, parseDoc, sync } from '../scripts/spec.mjs';

const JAVA = `class Shop {
  @GetMapping("/buy/{id}")
  public String buy(int id) {
    if (check(id)) { log("}"); }
    return "ok"; // }
  }
  @PostMapping("/buy")
  public String buy(Cart c) { return "cart"; }
  boolean check(int id) { return id > 0; }
}
`;
const REPO = `interface Chats {
  @Query("select c from Chat c")
  List<Chat> findLast();
  int count();
}
`;

function project(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'ancilla-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (file, text) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  };
  put('src/Shop.java', JAVA);
  put('src/Other.java', 'class Other {}');
  put('docs/spec/brd/BRD-01-shop.md', '---\nid: BRD-01\ntitle: Shop\n---\n## Offering\nSells things.\n');
  put('docs/spec/usecases/UC-01.1-buy.md', '---\nid: UC-01.1\ntitle: Buy\nbrd: BRD-01\ncode:\n  - src/Shop.java#buy\n---\n## Steps\n1. Buy.\n');
  put('docs/spec/usecases/UC-01.2-refund.md', '---\nid: UC-01.2\ntitle: Refund\nbrd: BRD-01\ncode:\n---\n## Steps\n1. Refund.\n');
  return { root, put, moved: () => drift(root, load(root)).map((d) => [d.id, d.moved.join()]) };
}

test('finds declarations, not calls', () => {
  const buy = declarations(JAVA, 'buy', 'a.java');
  assert.equal(buy.length, 2);
  assert.match(buy[0], /^@GetMapping[\s\S]*return "ok"; \/\/ }\n  }$/);
  assert.deepEqual(declarations(JAVA, 'check', 'a.java'), ['boolean check(int id) { return id > 0; }']);
  assert.match(declarations(REPO, 'findLast', 'a.java')[0], /^@Query[\s\S]*findLast\(\);$/);
  assert.equal(declarations('const go = async (a) => {\n  x({});\n};\ngo(1);\n', 'go', 'a.js')[0], 'const go = async (a) => {\n  x({});\n}');
  assert.equal(declarations('export function App({ a }) {\n  return a;\n}\n', 'App', 'a.jsx')[0], 'export function App({ a }) {\n  return a;\n}');
});

// [file, before, after]: the edit is inside `go`, so it must be seen.
const SEEN = {
  'annotation over several lines': ['a.java', 'class A { int x;\n@PreAuthorize(\n "ADMIN"\n)\nvoid go() { a(); } }', ['ADMIN', 'USER']],
  'annotation with braces': ['a.java', 'class A { int x;\n@Map({"/a", "/b"})\nvoid go() { a(); } }', ['/b', '/c']],
  'comment between annotation and method': ['a.java', 'class A { int x;\n@Role("ADMIN")\n// why\n\nvoid go() { a(); } }', ['ADMIN', 'USER']],
  'one-line method with "new" in its annotation': ['a.java', 'class A {\n@Get("/new") public String go() { return "1"; }\npublic String go(int a) { return "2"; } }', ['"1"', '"3"']],
  'text block with brace and quote': ['a.java', 'class A { void go() { q("""\n it\'s } // x "a"\n"""); b(1); } }', ['b(1)', 'b(2)']],
  'return type over two lines': ['a.java', 'class A { int x;\npublic List<Long>\n go() { a(); } }', ['Long', 'Integer']],
  'object return type': ['a.ts', 'async function go(a: string): Promise<{ ok: boolean }> { return 1 }', ['return 1', 'return 2']],
  'decorator with object': ['a.ts', 'class A {\n  @Get({\n    path: "/a",\n  })\n  go() { return 1; }\n}', ['/a', '/b']],
  'memo component': ['a.tsx', 'export const go = memo(({ a }: P) => {\n  const b = 1;\n\n  return <p>it\'s {a}</p>;\n});', ['</p>', '!</p>']],
  'entity in JSX': ['a.jsx', 'const go = () => (\n  <p>&nbsp;one</p>\n);', ['one', 'two']],
  'hook dependencies': ['a.jsx', 'const go = useCallback(() => { a(); }, [x]);', ['[x]', '[y]']],
  'generic arrow': ['a.ts', 'const go = <T,>(a: T) => { b(); return 1; };', ['return 1', 'return 2']],
  'callback-typed parameter': ['a.ts', 'const go = (cb: (x: number) => void) => { b(); return 1; };', ['return 1', 'return 2']],
  'schema object': ['a.ts', 'const go = z.object({\n  a: z.string(),\n\n  b: z.number(),\n});', ['z.number', 'z.date']],
  'nested template': ['a.js', 'function go() { x(`a ${b ? `}` : "}"} }`); return 1; }', ['return 1', 'return 2']],
  'brace in a regex': ['a.js', 'function go() { x(/}/); return 1; }', ['return 1', 'return 2']],
  'class field arrow': ['a.ts', 'class A {\n  static go = async (e) => { b(); return 1; };\n  other() { this.go(); }\n}', ['return 1', 'return 2']],
  'Python decorator over several lines': ['a.py', '@app.get(\n    "/a",\n)\ndef go():\n    return 1\n', ['/a', '/b']],
  'Python signature over several lines': ['a.py', 'def go(\n    a,\n    b,\n) -> int:\n    return 1\n', ['return 1', 'return 2']],
  'Python line leaving its if': ['a.py', 'def go():\n    if a:\n        x()\n        y()\n', ['        y()', '    y()']],
  'Python arguments left of the body': ['a.py', 'def go():\n    x = f(a,\nb)\n    y = 1 + \\\n2\n    return 1\n', ['return 1', 'return 3']],
  'conditional return type': ['a.ts', 'function go<T>(a: T): T extends string ? { a: T } : { b: T } { return 1; }', ['return 1', 'return 2']],
  'const continued after a blank line': ['a.js', 'const go = base\n\n  // tax\n  * 2;', ['* 2', '* 3']],
  'Python after a column-0 comment and string': ['a.py', 'def go():\n    s = """\ntext\n"""\n# note\n    return 1\n', ['return 1', 'return 2']],
};
for (const [name, [file, code, [from, to]]] of Object.entries(SEEN)) {
  test(`sees a change: ${name}`, () => {
    const was = declarations(code, 'go', file);
    assert.ok(was.length, 'found');
    assert.notDeepEqual(declarations(code.replace(from, to), 'go', file), was);
  });
}

test('a file it cannot read reliably is tracked whole', () => {
  assert.deepEqual(declarations('function go(s) { if (x) /a}b/.test(s); return 1; }', 'go', 'a.js'), []);
  assert.deepEqual(declarations('class A { void go() {', 'go', 'a.java'), []);
});

test('ignores the next function and unrelated edits', () => {
  for (const [file, code] of [
    ['a.js', 'function go() { x(/{/); return 1; }\nfunction next() { return 1; }'],
    ['a.js', 'const go = () => 1;\nconst next = 1;'],
    ['a.py', 'def go():\n    return 1\n\n\ndef next():\n    return 1\n'],
    ['a.java', 'class A { void go() { x(); }\n /** next 1 */\n @Get("1") int next() { return 1; } }'],
  ]) {
    const [head, tail] = [code.slice(0, code.indexOf('next')), code.slice(code.indexOf('next'))];
    assert.deepEqual(declarations(head + tail.replaceAll('1', '2'), 'go', file), declarations(code, 'go', file), code);
  }
});

test('each side that moves is reported as that side', (t) => {
  const p = project(t);
  assert.deepEqual(p.moved(), [['UC-01.1', ''], ['UC-01.2', '']]);
  assert.deepEqual(sync(p.root, []).synced, ['UC-01.1', 'UC-01.2']);
  assert.deepEqual(p.moved(), []);

  p.put('src/Shop.java', JAVA.replace('id > 0', 'id > 1'));
  assert.deepEqual(p.moved(), [], 'a change in another method is not drift');
  p.put('src/Shop.java', JAVA.replace(/\n/g, '\r\n').replace('/buy/{id}', '/order/{id}'));
  assert.deepEqual(p.moved(), [['UC-01.1', 'code']]);

  p.put('docs/spec/usecases/UC-01.1-buy.md', '---\nid: UC-01.1\ntitle: Buy\nbrd: BRD-01\ncode:\n  - src/Shop.java#buy\n---\n## Steps\n1. Order.\n');
  assert.deepEqual(p.moved(), [['UC-01.1', 'usecase,code']]);
  sync(p.root, ['UC-01.1']);
  p.put('docs/spec/brd/BRD-01-shop.md', '---\nid: BRD-01\ntitle: Shop\n---\n## Offering\nSells things.\n\n## Known problems\n- Slow.\n');
  p.put('docs/spec/brd/BRD-01-shop.md', '---\nid: BRD-01\ntitle: Shop\n---\n## Offering\nSells things.\n\n## Known problems\n- Slow.\n\n# Part 2\nA rule.\n');
  assert.equal(p.moved().length, 2, 'text after the ignored section counts');
  p.put('docs/spec/brd/BRD-01-shop.md', '---\nid: BRD-01\ntitle: Shop\n---\n## Offering\nSells things.\n\n## Known problems\n- Slow.\n');
  assert.deepEqual(p.moved(), [], 'a known problem does not touch the use cases');
  p.put('docs/spec/brd/BRD-01-shop.md', '---\nid: BRD-01\ntitle: Shop\n---\n## Offering\nRents things.\n\n## Known problems\n- Slow.\n');
  assert.deepEqual(p.moved(), [['UC-01.1', 'brd'], ['UC-01.2', 'brd']]);
});

test('broken links block sync and leave the record alone', (t) => {
  const p = project(t);
  sync(p.root, []);
  const before = readFileSync(path.join(p.root, 'docs/spec/.sync.json'), 'utf8');
  p.put('docs/spec/usecases/UC-01.1-buy.md', '---\nid: UC-01.1\ntitle: Buy\nbrd: BRD-09\ncode:\n  - src/Shop.java#gone\n  - src/None.java\n  - ../secret.txt\n---\nx\n');
  const { errors } = sync(p.root, ['UC-01.1']);
  assert.deepEqual(errors.map((e) => e.text), [
    'UC-01.1 points to BRD-09, which does not exist',
    'UC-01.1: src/Shop.java has no gone',
    'UC-01.1: src/None.java does not exist',
    'UC-01.1: ../secret.txt is outside the project',
  ]);
  assert.equal(readFileSync(path.join(p.root, 'docs/spec/.sync.json'), 'utf8'), before);
  assert.equal(sync(p.root, ['UC-77.1']).errors[0].text, 'UC-77.1 does not exist');
  assert.match(sync(p.root, ['BRD-01']).errors[0].text, /name the use cases/);
  p.put('docs/spec/brd/BRD-01-copy.md', '---\nid: BRD-01\ntitle: Copy\n---\nx\n');
  assert.match(sync(p.root, ['UC-01.2']).errors[0].text, /used by both/);
});

test('a removed method is not hidden by a longer name, and unindented lists are read', (t) => {
  const p = project(t);
  p.put('src/Shop.java', JAVA.replaceAll('buy', 'buyAll'));
  p.put('docs/spec/usecases/UC-01.1-buy.md', '---\nid: UC-01.1\ntitle: Buy\nbrd: BRD-01\ncode:\n- src/Shop.java#buy\n---\nx\n');
  assert.equal(sync(p.root, ['UC-01.1']).errors[0].text, 'UC-01.1: src/Shop.java has no buy');
});

test('runs through a linked folder', (t) => {
  const p = project(t);
  symlinkSync(path.resolve('scripts'), path.join(p.root, 'link'), 'junction');
  assert.equal(spawnSync(process.execPath, [path.join(p.root, 'link', 'spec.mjs'), 'check', '--root', p.root]).status, 1);
});

test('command line: exit codes and map', (t) => {
  const p = project(t);
  const run = (...a) => spawnSync(process.execPath, [path.resolve('scripts/spec.mjs'), ...a, '--root', p.root], { encoding: 'utf8' });
  assert.equal(run('check').status, 1);
  assert.equal(run('sync').status, 2, 'sync needs ids or --all');
  assert.equal(run('sync', '--all').status, 0);
  assert.equal(run('check').status, 0);
  const map = readFileSync(path.join(p.root, 'docs/spec/MAP.md'), 'utf8');
  assert.match(map, /\[BRD-01\]\(brd\/BRD-01-shop\.md\) Shop \| \[UC-01\.1\]\(usecases\/UC-01\.1-buy\.md\) Buy \| `src\/Shop\.java#buy`/);
  assert.match(map, /Refund \| not built yet/);
  assert.match(map, /- `src\/Other\.java`/);
  rmSync(path.join(p.root, 'docs'), { recursive: true });
  assert.equal(run('check').status, 2);
});

test('an unbuilt use case can say `code: []` or leave it bare', () => {
  for (const code of ['code: []', 'code:']) assert.deepEqual(parseDoc(`---\nid: UC-01.1\n${code}\n---\n## Steps\n`).meta.code, []);
});

test('a merge conflict in the record or an unknown option is explained, not guessed at', (t) => {
  const p = project(t);
  const run = (...a) => spawnSync(process.execPath, [path.resolve('scripts/spec.mjs'), ...a], { encoding: 'utf8' });
  assert.equal(run('check', `--root=${p.root}`).status, 2);
  p.put('docs/spec/.sync.json', '<<<<<<< HEAD\n{}\n');
  const r = run('check', '--root', p.root);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /^docs\/spec\/\.sync\.json is not valid JSON[^\n]*\n$/);
});

test('map links survive spaces, brackets and pipes', (t) => {
  const p = project(t);
  p.put('docs/spec/brd/BRD-02-a b (new).md', '---\nid: BRD-02\ntitle: Pay | refund\n---\n## Offering\nx\n');
  sync(p.root, []);
  assert.match(readFileSync(path.join(p.root, 'docs/spec/MAP.md'), 'utf8'), /\[BRD-02\]\(brd\/BRD-02-a%20b%20%28new%29\.md\) Pay \\\| refund/);
});
