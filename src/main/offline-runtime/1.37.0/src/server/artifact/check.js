const SCRIPT = /<script(?=[\s/>]|$)([^>]*)(?:>([\s\S]*?)(?:<\/script(?=[\s/>])[^>]*(?:>|$)|$)|$)/gi;
const CODE_TYPE = /^(?:|module|text\/babel|text\/jsx|(?:text|application)\/(?:java|ecma)script)$/i;
export const NOT_MARKUP = /<!--(?:-?>|[\s\S]*?(?:--!?>|$))|<(script|style|template|textarea|title)(?=[\s/>]|$)[^>]*(?:>[\s\S]*?(?:<\/\1(?=[\s/>])[^>]*(?:>|$)|$)|$)/gi;
export const META = /<meta\b[^>]*(?:>|$)/gi;
const CLAUDE_NAME = /\bname\s*=\s*["']?claude:/i;

const COMMENT = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y;
const STRING = /"[^"\\\n]*(?:\\[\s\S][^"\\\n]*)*"?|'[^'\\\n]*(?:\\[\s\S][^'\\\n]*)*'?/y;
const REGEX = /\/(?:[^\\/[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[a-z]*/y;
const TEMPLATE_TEXT = /[^\\`$]*(?:(?:\\[\s\S]|\$(?!\{))[^\\`$]*)*/y;
const PLAIN = /[^"'`{}/]+/y;
const BEFORE_REGEX = /(?:^|[(,=:[!&|?{};+\-*%<>~^]|\b(?:return|typeof|case|in|of|void|delete|do|else))\s*$/;
const ARGUMENT = /\(\s*$/;
const WORD = /^(["'])[a-z]+\1$/;

const CLAUDE = /\bwindow\s*\??\.\s*claude\b|\bclaude\s*\??\.\s*(?:use|complete)\b|\{[^{}]{0,300}\bclaude\b[^{}]{0,300}\}\s*=\s*window\b/;
const USE = /\buse\s*(?:\?\.\s*)?\(\s*["'](artifact|assets|comments|db|desktop|dictation|downloads|files|mcp|room|sample|self|tts|user)["']/g;
const COMPLETE = /\.\s*complete\s*(?:\?\.\s*)?\(/;
const STORAGE = /\bwindow\s*\??\.\s*storage\b/;
const OWN_STORAGE = /\bwindow\s*\.\s*storage\s*(?:\|\||\?\?)?=(?!=)/;

export const scriptsIn = (html) =>
  [...html.matchAll(SCRIPT)]
    .filter(([, attributes]) => !/\bsrc\s*=/i.test(attributes) && CODE_TYPE.test(/\btype\s*=\s*["']?([^"'\s>]*)/i.exec(attributes)?.[1] ?? ''))
    .map(([, , code]) => code ?? '');

export function codeOnly(code) {
  const depths = [];
  const out = [];
  let last = '';
  let at = 0;
  // A line on which one regular expression has no end has no other one after it. Without this, every slash on a long line reads the line to its end.
  let unended = -1;
  const regex = () => {
    if (at < unended) return '';
    const text = take(REGEX);
    if (!text) unended = code.indexOf('\n', at) < 0 ? code.length : code.indexOf('\n', at);
    return text;
  };
  const put = (text) => {
    out.push(text);
    last = (last + text).slice(-16);
  };
  const take = (pattern) => {
    pattern.lastIndex = at;
    const text = pattern.exec(code)?.[0] ?? '';
    at += text.length;
    return text;
  };
  const template = () => {
    take(TEMPLATE_TEXT);
    if (code[at] === '$') {
      at += 2;
      put('${');
      depths.push(0);
    } else {
      at += 1;
      put('`');
    }
  };
  while (at < code.length) {
    const char = code[at];
    if (char === '"' || char === "'") {
      const argument = ARGUMENT.test(last);
      const text = take(STRING);
      put(argument && WORD.test(text) ? text : char + char);
    } else if (char === '/') {
      if (take(COMMENT)) put(' ');
      else if (BEFORE_REGEX.test(last) && regex()) put('/x/');
      else put(code[at++]);
    } else if (char === '`') {
      at += 1;
      put('`');
      template();
    } else if (char === '}' && depths.at(-1) === 0) {
      at += 1;
      put('}');
      depths.pop();
      template();
    } else if (char === '{' || char === '}') {
      if (depths.length) depths[depths.length - 1] += char === '{' ? 1 : -1;
      put(code[at++]);
    } else {
      put(take(PLAIN));
    }
  }
  return out.join('');
}

export function artifactIn(html) {
  if (typeof html !== 'string' || !/\bclaude\b|\bstorage\b/.test(html)) return null;
  const tag = (html.replace(NOT_MARKUP, '').match(META) ?? []).some((each) => CLAUDE_NAME.test(each));
  const code = scriptsIn(html).map(codeOnly).join('\n;\n');
  const calls = CLAUDE.test(code) ? [...code.matchAll(USE)].map((match) => match[1]) : [];
  if (CLAUDE.test(code) && COMPLETE.test(code)) calls.push('complete');
  if (STORAGE.test(code) && !OWN_STORAGE.test(code)) calls.push('storage');
  return tag || calls.length ? { tag, calls: [...new Set(calls)].sort() } : null;
}
