// Finds the text of a named method, function, class or constant.
// When unsure it returns more text, or nothing (the caller then tracks the whole file):
// an extra "changed" costs a look, a missed change defeats the tool.
import path from 'node:path';

const JS = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts']);
const OPEN = '({[';
const CLOSE = ')}]';

// Same-length copy of the text: comments become spaces, strings and regexes become quotes.
// Brackets and words found in it are real code, at the same offsets as in the original.
function mask(text, ext) {
  const out = text.split('');
  const js = JS.has(ext);
  const fill = (from, to, ch) => {
    for (let i = from; i < to; i++) if (ch !== ' ' || out[i] !== '\n') out[i] = ch;
    return to;
  };
  const quoted = (i, end, multiline) => {
    for (let j = i + end.length; j < text.length; j++) {
      if (text[j] === '\\') j++;
      else if (text.startsWith(end, j)) return j + end.length;
      else if (text[j] === '\n' && !multiline) return -1;
      else if (end === '`' && js && text.startsWith('${', j)) j = scan(j + 2, true) - 1;
    }
    return -1;
  };
  const regex = (i) => {
    let p = i - 1;
    while (p >= 0 && /\s/.test(out[p])) p--;
    const prev = out.slice(Math.max(0, p - 7), p + 1).join('');
    if (p >= 0 && !/(?:[(,=:[!&|?{;]|=>|\b(?:return|typeof|case))$/.test(prev)) return -1;
    for (let j = i + 1, set = false; j < text.length && text[j] !== '\n'; j++) {
      if (text[j] === '\\') j++;
      else if (text[j] === '[') set = true;
      else if (text[j] === ']') set = false;
      else if (text[j] === '/' && !set) return j + 1;
    }
    return -1;
  };
  function scan(i, inTemplate) {
    let depth = 0;
    while (i < text.length) {
      const c = text[i];
      let end = -1;
      if (ext === '.py' ? c === '#' : text.startsWith('//', i)) {
        end = text.indexOf('\n', i);
        i = fill(i, end < 0 ? text.length : end, ' ');
        continue;
      }
      if (ext !== '.py' && text.startsWith('/*', i)) {
        end = text.indexOf('*/', i + 2);
        i = fill(i, end < 0 ? text.length : end + 2, ' ');
        continue;
      }
      if (c === '"' || c === "'" || c === '`') {
        const triple = c !== '`' && !js && text.startsWith(c.repeat(3), i);
        end = quoted(i, triple ? c.repeat(3) : c, triple || c === '`');
      } else if (c === '/' && js) end = regex(i);
      if (end > 0) {
        i = fill(i, end, '"');
        continue;
      }
      if (inTemplate && c === '{') depth++;
      if (inTemplate && c === '}' && depth-- === 0) return i + 1;
      i++;
    }
    return i;
  }
  scan(0, false);
  return out.join('');
}

// Unbalanced brackets mean the mask misread something, so no position in it can be trusted.
function balanced(code) {
  const stack = [];
  for (const c of code) {
    if (OPEN.includes(c)) stack.push(c);
    else if (CLOSE.includes(c) && OPEN.indexOf(stack.pop()) !== CLOSE.indexOf(c)) return false;
  }
  return !stack.length;
}

// End of a Python line, following brackets and backslashes on to the next one.
function lineEnd(code, from) {
  let i = from;
  while (i < code.length && (code[i] !== '\n' || code[i - 1] === '\\')) i = OPEN.includes(code[i]) ? closing(code, i) : i + 1;
  return i;
}

function closing(code, open) {
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    if (OPEN.includes(code[i])) depth++;
    else if (CLOSE.includes(code[i]) && --depth === 0) return i + 1;
  }
  return code.length;
}

function opening(code, close) {
  let depth = 0;
  for (let i = close; i >= 0; i--) {
    if (CLOSE.includes(code[i])) depth++;
    else if (OPEN.includes(code[i]) && --depth === 0) return i;
  }
  return 0;
}

// The body's `{`, or the `;` of a method without one. Steps over object types such as `Promise<{ ok: boolean }>`.
function bodyStart(code, from) {
  let head = '';
  for (let i = from; i < code.length; i++) {
    if (code[i] === ';') return { at: i, head };
    if (code[i] === '{') {
      if (!/(?:[:|&<,?]|=>)\s*$/.test(head)) return { at: i, head };
      i = closing(code, i) - 1;
      head += 'T';
    } else head += code[i];
  }
  return null;
}

// End of `const x = ...`: a `;` or a blank line outside all brackets.
function statementEnd(code, from) {
  for (let i = from; i < code.length; i++) {
    if (OPEN.includes(code[i])) i = closing(code, i) - 1;
    else if (code[i] === ';' || CLOSE.includes(code[i])) return i;
    else if (code[i] === '\n' && /^\n[^\S\n]*(\n|$)/.test(code.slice(i, i + 200)) && !/[=,>&|?:+(]\s*$/.test(code.slice(from, i)) && !/^\s*(?:[-+*/%^.?:&|<>={]|!=|(?:in|instanceof|as|satisfies)\b)/.test(code.slice(i))) return i;
  }
  return code.length;
}

// Start of the declaration, with its annotations and modifiers.
function declarationStart(code, index, ext) {
  let start = code.lastIndexOf('\n', index - 1) + 1;
  if (ext !== '.py' && !JS.has(ext)) {
    start = index;
    while (start > 0 && !';{}'.includes(code[start - 1])) start = code[start - 1] === ')' ? opening(code, start - 1) : start - 1;
    return start + code.slice(start).search(/\S/);
  }
  for (;;) {
    let p = start - 1;
    while (p >= 0 && /\s/.test(code[p])) p--;
    while (p >= 0 && code[p] !== '\n') p = (CLOSE.includes(code[p]) ? opening(code, p) : p) - 1;
    if (!/^\s*@/.test(code.slice(p + 1, start))) return start;
    start = p + 1;
  }
}

const CALL_CONTEXT = /\b(if|while|for|switch|match|return|await|new|throw|else|case|assert|yield)\b|\.\s*$/;
const RETURN_TYPE = /^\s*(?:(?:throws|where)\b[^;{}]*|(?::|->)[^;{}]*|\([^;{}]*\)|[\w.*[\]]+)?\s*$/;

export const wordPattern = (symbol) => new RegExp(`(?<![\\w$])${symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w$])`, 'g');

// Every declaration of `symbol`, overloads included.
export function declarations(text, symbol, file) {
  const ext = path.extname(file).toLowerCase();
  const code = mask(text, ext);
  if (!balanced(code)) return [];
  const found = [];
  for (const { index } of code.matchAll(wordPattern(symbol))) {
    const lineStart = code.lastIndexOf('\n', index - 1) + 1;
    const before = code.slice(lineStart, index);
    const after = index + symbol.length;
    let end;
    if (ext === '.py') {
      if (!/^\s*(async\s+)?(def|class)\s+$/.test(before)) continue;
      let i = after;
      while (i < code.length && code[i] !== ':') i = OPEN.includes(code[i]) ? closing(code, i) : i + 1;
      const indent = before.match(/^\s*/)[0].length;
      end = lineEnd(code, i);
      for (let from = end; from < code.length; ) {
        const next = lineEnd(code, from + 1);
        const line = code.slice(from + 1, next);
        if (line.trim() && line.match(/^[^\S\n]*/)[0].length <= indent) break;
        if (line.trim()) end = next;
        from = next;
      }
    } else if (/\b(class|interface|enum|record|struct|trait|object)\s+$/.test(before)) {
      const body = bodyStart(code, after);
      if (body) end = closing(code, body.at);
    } else if (/^\s*(<[^>()]*>\s*)?\(/.test(code.slice(after, after + 500)) && !CALL_CONTEXT.test(before)) {
      const body = bodyStart(code, closing(code, code.indexOf('(', after)));
      if (body && RETURN_TYPE.test(body.head)) {
        if (code[body.at] === '{') end = closing(code, body.at);
        else if (/[\w>\]]\s+$/.test(before)) end = body.at + 1;
      }
    } else if (/\b(const|let|var)\s+$/.test(before) || (JS.has(ext) && /^\s*((public|private|protected|static|readonly)\s+)*$/.test(before) && /^\s*(:[^=;]+)?=(?![=>])/.test(code.slice(after, after + 500)))) {
      end = statementEnd(code, after);
    }
    if (end !== undefined) found.push(text.slice(declarationStart(code, index, ext), end));
  }
  return found;
}
