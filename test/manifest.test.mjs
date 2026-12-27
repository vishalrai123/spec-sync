import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (rel) => JSON.parse(readFileSync(path.join(root, rel), 'utf8'));

const SKILLS = ['brd-to-usecase', 'check', 'code-to-brd', 'code-to-usecase', 'usecase-to-brd'];
const ALLOWED_AGY_KEYS = new Set([
  '$schema',
  'name',
  'displayName',
  'version',
  'description',
  'logo',
  'suggestedPrompts',
  'author',
  'homepage',
  'repository',
  'license',
  'keywords',
  'disabled',
]);
const BINARY_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.ico', '.woff2', '.woff', '.ttf']);

function walk(dir, acc = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

test('package and Claude Code manifests agree on ancilla 1.0.0', () => {
  const pkg = readJson('package.json');
  const plugin = readJson('.claude-plugin/plugin.json');
  const market = readJson('.claude-plugin/marketplace.json');

  assert.equal(pkg.name, 'ancilla');
  assert.equal(pkg.version, '1.0.0');

  assert.equal(plugin.name, 'ancilla');
  assert.equal(plugin.version, '1.0.0');
  assert.equal(plugin.repository, 'https://github.com/vishalrai123/ancilla');
  assert.ok(plugin.description.length > 0);

  assert.equal(market.name, 'ancilla');
  assert.equal(market.plugins[0].name, 'ancilla');
  assert.equal(market.plugins[0].source, './');
});

test('Antigravity manifest uses only valid fields and points to existing assets', () => {
  const agy = readJson('.antigravity-plugin/plugin.json');
  for (const key of Object.keys(agy)) {
    assert.ok(ALLOWED_AGY_KEYS.has(key), `unexpected top-level key in .antigravity-plugin/plugin.json: ${key}`);
  }
  assert.equal(agy.name, 'ancilla');
  assert.equal(agy.displayName, 'Ancilla');
  assert.equal(agy.version, '1.0.0');
  assert.equal(agy.repository, 'https://github.com/vishalrai123/ancilla');
  assert.ok(Array.isArray(agy.suggestedPrompts) && agy.suggestedPrompts.length >= 1 && agy.suggestedPrompts.length <= 3);
  assert.ok(existsSync(path.join(root, agy.logo)), `logo not found: ${agy.logo}`);
});

test('all skills have valid dual-runtime frontmatter and plugin-root fallback', () => {
  const skillDirs = readdirSync(path.join(root, 'skills'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  assert.deepEqual(skillDirs, SKILLS);

  assert.ok(existsSync(path.join(root, 'references/format.md')));
  assert.ok(existsSync(path.join(root, 'scripts/spec.mjs')));

  for (const name of SKILLS) {
    const text = readFileSync(path.join(root, 'skills', name, 'SKILL.md'), 'utf8');
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    assert.ok(m, `${name}: missing YAML frontmatter`);
    const [, fm, body] = m;
    assert.match(fm, new RegExp(`^name: ${name}$`, 'm'), `${name}: name must match folder`);
    assert.match(name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    const desc = fm.match(/^description:\s*(.+)$/m)?.[1];
    assert.ok(desc && desc.length <= 1024 && /^"?Use when /.test(desc), `${name}: description must start with "Use when " and be <=1024 chars`);
    assert.match(body, /CLAUDE_PLUGIN_ROOT/, `${name}: should reference CLAUDE_PLUGIN_ROOT`);
    assert.match(body, /two levels above/, `${name}: should fall back to two levels above SKILL.md`);
    assert.match(body, /references\/format\.md/, `${name}: should link references/format.md`);
    assert.match(body, /scripts\/spec\.mjs/, `${name}: should invoke scripts/spec.mjs`);
  }
});

test('no file or filename retains the previous plugin name', () => {
  const legacy = new RegExp(['spec', 'sync'].join('[-_ ]?'), 'i');
  const hits = [];
  for (const full of walk(root)) {
    const rel = path.relative(root, full).replace(/\\/g, '/');
    if (legacy.test(rel)) hits.push(`filename: ${rel}`);
    if (BINARY_EXTS.has(path.extname(full).toLowerCase())) continue;
    const content = readFileSync(full, 'utf8');
    if (legacy.test(content)) hits.push(`content: ${rel}`);
  }
  assert.deepEqual(hits, []);
});
