#!/usr/bin/env node
// Links BRDs, use cases and code, and says which side moved since they last agreed.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { declarations, wordPattern } from './declarations.mjs';

const SPEC = 'docs/spec';
const STATE = `${SPEC}/.sync.json`;
const MAP = `${SPEC}/MAP.md`;

const digest = (text) => createHash('sha256').update(text).digest('hex').slice(0, 12);
const hash = (text) => digest(text.replace(/\s+/g, ' ').trim());
// Indentation is meaning in Python, so only blank lines and line ends are ignored there.
const hashCode = (text, file) => (file.endsWith('.py') ? digest(text.split(/\s*\n/).filter(Boolean).join('\n').trimEnd()) : hash(text));
// Known problems and open questions describe the code or ask about it; no use case depends on them.
const brdText = (body) => body.replace(/^## (Known problems|Open questions)\s*\n[\s\S]*?(?=^##? |(?![\s\S]))/gm, '');
const count = (n, thing) => `${n} ${thing}${n === 1 ? '' : 's'}`;
const byId = (a, b) => a.localeCompare(b, 'en', { numeric: true });

export function parseDoc(text) {
  const m = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return null;
  const meta = {};
  let key;
  for (const line of m[1].split('\n')) {
    const item = line.match(/^\s*-\s+(.+)$/);
    const pair = line.match(/^(\w+):\s*(.*)$/);
    if (item && Array.isArray(meta[key])) meta[key].push(item[1].trim());
    else if (pair) {
      key = pair[1];
      meta[key] = pair[2].trim().replace(/^\[\s*\]$/, '') || [];
    }
  }
  return { meta, body: m[2] };
}

function hashRef(root, ref) {
  const [file, symbol] = ref.split('#');
  const full = path.resolve(root, file);
  if (path.relative(root, full).startsWith('..') || path.isAbsolute(path.relative(root, full))) return { error: `${file} is outside the project` };
  if (!existsSync(full) || !statSync(full).isFile()) return { error: `${file} does not exist` };
  const text = readFileSync(full, 'utf8');
  if (!symbol) return { hash: hashCode(text, file) };
  const found = declarations(text, symbol, file);
  if (found.length) return { hash: hashCode(found.join('\n'), file) };
  // An unknown language still gets tracked, just at file level.
  return wordPattern(symbol).test(text) ? { hash: hashCode(text, file) } : { error: `${file} has no ${symbol}` };
}

export function load(root) {
  const errors = [];
  const read = (dir, pattern) => {
    const docs = new Map();
    const full = path.join(root, SPEC, dir);
    if (!existsSync(full)) return docs;
    for (const name of readdirSync(full).filter((f) => f.endsWith('.md')).sort(byId)) {
      const file = `${SPEC}/${dir}/${name}`;
      const doc = parseDoc(readFileSync(path.join(full, name), 'utf8'));
      const id = doc?.meta.id;
      if (!pattern.test(id)) errors.push({ text: `${file}: needs a header with an id like ${dir === 'brd' ? 'BRD-01' : 'UC-01.1'}` });
      else if (docs.has(id)) errors.push({ id, text: `${id} is used by both ${docs.get(id).file} and ${file}` });
      else docs.set(id, { ...doc.meta, id, file, hash: hash(dir === 'brd' ? brdText(doc.body) : doc.body) });
    }
    return docs;
  };
  const brds = read('brd', /^BRD-\d+$/);
  const ucs = read('usecases', /^UC-\d+\.\d+$/);
  for (const uc of ucs.values()) {
    uc.code = [uc.code ?? []].flat();
    if (!brds.has(uc.brd)) errors.push({ id: uc.id, text: `${uc.id} points to ${[uc.brd].flat().join() || 'no BRD'}, which does not exist` });
    const hashes = uc.code.map((ref) => {
      const r = hashRef(root, ref);
      if (r.error) errors.push({ id: uc.id, text: `${uc.id}: ${r.error}` });
      return `${ref}=${r.hash}`;
    });
    uc.now = { brd: brds.get(uc.brd)?.hash, usecase: uc.hash, code: hash(hashes.join('\n')) };
  }
  return { brds, ucs, errors };
}

function readState(root) {
  const file = path.join(root, STATE);
  if (!existsSync(file)) return {};
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw new Error(`${STATE} is not valid JSON, usually after a merge. Take either side of the merge, then run check and compare what it lists.`);
  }
}

const NAMES = { brd: 'BRD', usecase: 'use case', code: 'code' };
const ADVICE = {
  code: (uc) => `code changed: run code-to-usecase ${uc.id}`,
  brd: (uc) => `${uc.brd} changed: run brd-to-usecase ${uc.brd}`,
  usecase: (uc) => `use case changed: run usecase-to-brd ${uc.id}${uc.code.length ? ', and check the code still does this' : ''}`,
};

export function drift(root, { ucs }) {
  const state = readState(root);
  const out = [];
  for (const uc of ucs.values()) {
    const was = state[uc.id];
    if (!was) {
      out.push({ id: uc.id, moved: [], text: `${uc.id}: never synced` });
      continue;
    }
    const moved = Object.keys(uc.now).filter((k) => uc.now[k] !== was[k]);
    if (moved.length === 1) out.push({ id: uc.id, moved, text: `${uc.id}: ${ADVICE[moved[0]](uc)}` });
    else if (moved.length > 1) out.push({ id: uc.id, moved, text: `${uc.id}: CONFLICT, ${new Intl.ListFormat('en').format(moved.map((k) => NAMES[k]))} ${moved.length === 2 ? 'both' : 'all'} changed: ask which one is right` });
  }
  for (const id of Object.keys(state)) if (!ucs.has(id)) out.push({ id, moved: ['removed'], text: `${id}: use case was deleted: check its code and BRD, then sync` });
  return out;
}

// Files next to mapped ones, with the same extension, that no use case mentions.
export function uncovered(root, { ucs }) {
  const mapped = new Set([...ucs.values()].flatMap((u) => u.code.map((r) => r.split('#')[0])));
  const out = new Set();
  for (const file of mapped) {
    const dir = path.posix.dirname(file);
    if (!existsSync(path.join(root, dir))) continue;
    for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const other = path.posix.join(dir, entry.name);
      if (entry.isFile() && path.extname(entry.name) === path.extname(file) && !mapped.has(other)) out.add(other);
    }
  }
  return [...out].sort();
}

export function writeMap(root, spec) {
  const { brds, ucs } = spec;
  const link = (d) => `[${d.id}](${encodeURI(path.posix.relative(SPEC, d.file)).replace(/[()]/g, escape)}) ${String(d.title).replaceAll('|', '\\|')}`;
  const code = (refs) => refs.map((r) => `\`${r}\``).join('<br>') || 'not built yet';
  const rows = [];
  for (const brd of [...brds.values()].sort((a, b) => byId(a.id, b.id))) {
    const own = [...ucs.values()].filter((u) => u.brd === brd.id).sort((a, b) => byId(a.id, b.id));
    if (!own.length) rows.push(`| ${link(brd)} | none yet | |`);
    own.forEach((u, i) => rows.push(`| ${i ? '' : link(brd)} | ${link(u)} | ${code(u.code)} |`));
  }
  const files = new Map();
  for (const u of ucs.values()) for (const f of new Set(u.code.map((r) => r.split('#')[0]))) files.set(f, [...(files.get(f) ?? []), u.id]);
  const lines = [
    '# Spec map', '', '<!-- Generated by Ancilla. Do not edit: run `spec.mjs map`. -->', '',
    '| What | Where |', '|---|---|',
    `| BRDs: what a screen offers and its rules | \`${SPEC}/brd/\` |`,
    `| Use cases: what a person does, step by step | \`${SPEC}/usecases/\` |`,
    '| Code | listed below; each use case names its own |', '',
    '## From BRD to code', '', '| BRD | Use case | Code |', '|---|---|---|', ...rows, '',
    '## From code to use case', '', '| File | Use cases |', '|---|---|',
    ...[...files].sort(([a], [b]) => a.localeCompare(b)).map(([f, ids]) => `| \`${f}\` | ${ids.sort(byId).join(', ')} |`), '',
    '## Code no use case mentions', '', 'Only folders that already hold mapped code are searched.', '',
    ...(uncovered(root, spec).map((f) => `- \`${f}\``)), '',
  ];
  writeFileSync(path.join(root, MAP), lines.join('\n'));
}

export function sync(root, ids) {
  const spec = load(root);
  const unknown = ids.filter((id) => !spec.ucs.has(id) && !Object.hasOwn(readState(root), id));
  if (unknown.length) return { errors: unknown.map((id) => ({ text: /^BRD/.test(id) ? `${id}: name the use cases you compared, not the BRD` : `${id} does not exist` })), synced: [] };
  const targets = [...spec.ucs.values()].filter((uc) => !ids.length || ids.includes(uc.id));
  const errors = spec.errors.filter((e) => !e.id || !ids.length || targets.some((t) => t.id === e.id || t.brd === e.id));
  if (errors.length) return { errors, synced: [] };
  const state = readState(root);
  for (const uc of targets) state[uc.id] = uc.now;
  for (const id of Object.keys(state)) if (!spec.ucs.has(id) && (!ids.length || ids.includes(id))) delete state[id];
  const sorted = Object.fromEntries(Object.keys(state).sort(byId).map((k) => [k, state[k]]));
  writeFileSync(path.join(root, STATE), `${JSON.stringify(sorted, null, 2)}\n`);
  writeMap(root, spec);
  return { errors: [], synced: targets.map((t) => t.id) };
}

function main([command, ...args]) {
  const at = args.indexOf('--root');
  const root = path.resolve(at >= 0 ? args.splice(at, 2)[1] ?? '.' : '.');
  const all = args.includes('--all');
  const ids = args.filter((a) => a !== '--all');
  const unknown = ids.find((a) => a.startsWith('-'));
  const show = (items) => items.forEach((i) => console.log(`  ${i.text}`));
  if (!unknown && command === 'sync' && (ids.length || all)) {
    const { errors, synced } = sync(root, ids);
    if (errors.length) {
      console.log('Not synced. Fix these first:');
      show(errors);
      return 1;
    }
    console.log(`Synced ${count(synced.length, 'use case')}. Map: ${MAP}`);
    return 0;
  }
  if (!unknown && (command === 'map' || command === 'check')) {
    const spec = load(root);
    if (!spec.brds.size && !spec.ucs.size) {
      console.log(`No specs in ${path.join(root, SPEC)}. Start with code-to-brd.`);
      return 2;
    }
    if (command === 'map') {
      writeMap(root, spec);
      console.log(`Wrote ${MAP}`);
      return 0;
    }
    const moved = drift(root, spec);
    const empty = [...spec.brds.values()].filter((b) => ![...spec.ucs.values()].some((u) => u.brd === b.id));
    const missed = uncovered(root, spec);
    console.log(`${count(spec.brds.size, 'BRD')}, ${count(spec.ucs.size, 'use case')}`);
    if (spec.errors.length) console.log(`Broken links (${spec.errors.length}):`), show(spec.errors);
    if (moved.length) console.log(`Out of step (${moved.length}):`), show(moved);
    if (empty.length) console.log(`BRDs with no use case: ${empty.map((b) => b.id).join(', ')}`);
    if (missed.length) console.log(`Code no use case mentions: ${missed.length} file(s), listed in ${MAP}`);
    if (!spec.errors.length && !moved.length) console.log('BRDs, use cases and code agree.');
    return spec.errors.length || moved.length ? 1 : 0;
  }
  if (unknown) console.log(`Unknown option ${unknown}.`);
  console.log('Usage: spec.mjs check | map | sync <UC ids...> | sync --all   [--root <project>]');
  return 2;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 2;
  }
}
