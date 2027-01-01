var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/server/artifact/index.js
var index_exports = {};
__export(index_exports, {
  addArtifactLines: () => addArtifactLines,
  artifactIn: () => artifactIn,
  countsIn: () => countsIn,
  insertionPoint: () => insertionPoint,
  scriptsIn: () => scriptsIn
});
module.exports = __toCommonJS(index_exports);

// src/server/artifact/check.js
var SCRIPT = /<script(?=[\s/>]|$)([^>]*)(?:>([\s\S]*?)(?:<\/script(?=[\s/>])[^>]*(?:>|$)|$)|$)/gi;
var CODE_TYPE = /^(?:|module|text\/babel|text\/jsx|(?:text|application)\/(?:java|ecma)script)$/i;
var NOT_MARKUP = /<!--(?:-?>|[\s\S]*?(?:--!?>|$))|<(script|style|template|textarea|title)(?=[\s/>]|$)[^>]*(?:>[\s\S]*?(?:<\/\1(?=[\s/>])[^>]*(?:>|$)|$)|$)/gi;
var META = /<meta\b[^>]*(?:>|$)/gi;
var CLAUDE_NAME = /\bname\s*=\s*["']?claude:/i;
var COMMENT = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y;
var STRING = /"[^"\\\n]*(?:\\[\s\S][^"\\\n]*)*"?|'[^'\\\n]*(?:\\[\s\S][^'\\\n]*)*'?/y;
var REGEX = /\/(?:[^\\/[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[a-z]*/y;
var TEMPLATE_TEXT = /[^\\`$]*(?:(?:\\[\s\S]|\$(?!\{))[^\\`$]*)*/y;
var PLAIN = /[^"'`{}/]+/y;
var BEFORE_REGEX = /(?:^|[(,=:[!&|?{};+\-*%<>~^]|\b(?:return|typeof|case|in|of|void|delete|do|else))\s*$/;
var ARGUMENT = /\(\s*$/;
var WORD = /^(["'])[a-z]+\1$/;
var CLAUDE = /\bwindow\s*\??\.\s*claude\b|\bclaude\s*\??\.\s*(?:use|complete)\b|\{[^{}]{0,300}\bclaude\b[^{}]{0,300}\}\s*=\s*window\b/;
var USE = /\buse\s*(?:\?\.\s*)?\(\s*["'](artifact|assets|comments|db|desktop|dictation|downloads|files|mcp|room|sample|self|tts|user)["']/g;
var COMPLETE = /\.\s*complete\s*(?:\?\.\s*)?\(/;
var STORAGE = /\bwindow\s*\??\.\s*storage\b/;
var OWN_STORAGE = /\bwindow\s*\.\s*storage\s*(?:\|\||\?\?)?=(?!=)/;
var scriptsIn = (html) => [...html.matchAll(SCRIPT)].filter(([, attributes]) => !/\bsrc\s*=/i.test(attributes) && CODE_TYPE.test(/\btype\s*=\s*["']?([^"'\s>]*)/i.exec(attributes)?.[1] ?? "")).map(([, , code]) => code ?? "");
function codeOnly(code) {
  const depths = [];
  const out = [];
  let last = "";
  let at = 0;
  let unended = -1;
  const regex = () => {
    if (at < unended) return "";
    const text = take(REGEX);
    if (!text) unended = code.indexOf("\n", at) < 0 ? code.length : code.indexOf("\n", at);
    return text;
  };
  const put = (text) => {
    out.push(text);
    last = (last + text).slice(-16);
  };
  const take = (pattern) => {
    pattern.lastIndex = at;
    const text = pattern.exec(code)?.[0] ?? "";
    at += text.length;
    return text;
  };
  const template = () => {
    take(TEMPLATE_TEXT);
    if (code[at] === "$") {
      at += 2;
      put("${");
      depths.push(0);
    } else {
      at += 1;
      put("`");
    }
  };
  while (at < code.length) {
    const char = code[at];
    if (char === '"' || char === "'") {
      const argument = ARGUMENT.test(last);
      const text = take(STRING);
      put(argument && WORD.test(text) ? text : char + char);
    } else if (char === "/") {
      if (take(COMMENT)) put(" ");
      else if (BEFORE_REGEX.test(last) && regex()) put("/x/");
      else put(code[at++]);
    } else if (char === "`") {
      at += 1;
      put("`");
      template();
    } else if (char === "}" && depths.at(-1) === 0) {
      at += 1;
      put("}");
      depths.pop();
      template();
    } else if (char === "{" || char === "}") {
      if (depths.length) depths[depths.length - 1] += char === "{" ? 1 : -1;
      put(code[at++]);
    } else {
      put(take(PLAIN));
    }
  }
  return out.join("");
}
function artifactIn(html) {
  if (typeof html !== "string" || !/\bclaude\b|\bstorage\b/.test(html)) return null;
  const tag = (html.replace(NOT_MARKUP, "").match(META) ?? []).some((each) => CLAUDE_NAME.test(each));
  const code = scriptsIn(html).map(codeOnly).join("\n;\n");
  const calls = CLAUDE.test(code) ? [...code.matchAll(USE)].map((match) => match[1]) : [];
  if (CLAUDE.test(code) && COMPLETE.test(code)) calls.push("complete");
  if (STORAGE.test(code) && !OWN_STORAGE.test(code)) calls.push("storage");
  return tag || calls.length ? { tag, calls: [...new Set(calls)].sort() } : null;
}

// src/pack/form.js
var PACKED = /data:([\w.+-]+\/[\w.+-]+(?:;charset=[\w-]+)?);from=([\w.%-]+)(?:;of=([0-9a-f]{16}))?;base64,/g;
function decoded(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}
function addressOf(address) {
  PACKED.lastIndex = 0;
  const match = address.startsWith("data:") ? PACKED.exec(address) : null;
  return match?.index === 0 && decoded(match[2]) || address;
}

// src/server/artifact/lines.js
var SPACE = /\s*/y;
var COMMENT2 = /<!--(?:-?>|[\s\S]*?--!?>)|<[?!](?!--|doctype)[^>]*>/iy;
var DOCTYPE = /<!doctype[^>]*>/iy;
var OPENING = /<(html|head|meta|title|base|script)(?=[\s/>])((?:=\s*(?:"[^"]*"|'[^']*')|(?!=\s*["'])[^>])*)>/iy;
var DATA = /\btype\s*=\s*["']?application\/json\b/i;
var CLOSING = { title: /<\/title(?=[\s/>])[^>]*(?:>|$)/gi, script: /<\/script(?=[\s/>])[^>]*(?:>|$)/gi };
function insertionPoint(html) {
  let at = html.charCodeAt(0) === 65279 ? 1 : 0;
  const take = (pattern, from) => {
    pattern.lastIndex = from;
    return pattern.exec(html);
  };
  for (; ; ) {
    const next = at + take(SPACE, at)[0].length;
    const passed = take(COMMENT2, next) ?? take(DOCTYPE, next);
    if (passed) {
      at = next + passed[0].length;
      continue;
    }
    const opening = take(OPENING, next);
    if (!opening) return at;
    const [tag, name, attributes] = opening;
    if (name.toLowerCase() === "script" && !DATA.test(attributes)) return at;
    const closing = CLOSING[name.toLowerCase()];
    const end = closing ? take(closing, next + tag.length) : null;
    if (closing && (!end || name.toLowerCase() === "script" && html.slice(next, end.index).includes("<!--"))) return at;
    at = end ? end.index + end[0].length : next + tag.length;
  }
}
function countsIn(value) {
  const counts = {};
  const add = (name) => {
    counts[name] = (Object.hasOwn(counts, name) ? counts[name] : 0) + 1;
  };
  for (const path of Object.keys(value?.docs ?? {})) add(path.split("/").filter((_part, i) => i % 2 === 0).join("/"));
  for (const _key of Object.keys(value?.kv ?? {})) add("window.storage");
  return counts;
}
var ARTIFACT_SCRIPT = /^(?:https?:)?\/\/clayjs\.com\/[\w.-]+\/artifact\.js(?:[?#]|$)/i;
var SCRIPT_LINE = (calls) => `
<script src="https://clayjs.com/v1/artifact.js" data-calls="${calls.join(" ")}"></script>`;
var DATA_LINE = '\n<script type="application/json" merge="claude" clay="live kept">{"docs":{}}</script>';
var CLAYJS = /(?:^|\/)clay(?:\.standalone)?\.js(?:[?#]|$)/i;
var cut = (html, { start, end }) => ({ start: html[start - 1] === "\n" ? start - 1 : start, end, text: "" });
var attributeOf = (tag, name) => {
  const found = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(tag);
  return found ? found[1] ?? found[2] ?? found[3] : null;
};
function isBlocked(html) {
  return (html.replace(NOT_MARKUP, "").match(META) ?? []).some((tag) => {
    if (!/^content-security-policy$/i.test(attributeOf(tag, "http-equiv") ?? "")) return false;
    const rules = (attributeOf(tag, "content") ?? "").toLowerCase().split(";").map((rule) => rule.trim().split(/\s+/));
    const allows = (names, wanted) => {
      const sources = names.map((name) => rules.find(([each]) => each === name)).find(Boolean);
      return !sources || sources.some((source) => wanted.includes(source)) && !sources.includes("'strict-dynamic'");
    };
    return !allows(["script-src-elem", "script-src", "default-src"], ["*", "https:", "clayjs.com", "https://clayjs.com", "https://clayjs.com/", "https://clayjs.com/v1/artifact.js"]) || !allows(["connect-src", "default-src"], ["*", "'self'"]);
  });
}
function addArtifactLines(html, { calls = artifactIn(html)?.calls ?? [] } = {}) {
  const names = calls.filter((name) => /^[a-z]+$/.test(name));
  const scripts = [...html.matchAll(NOT_MARKUP)].filter(([, name]) => name?.toLowerCase() === "script").map((found) => {
    const [opening] = /^<script\b[^>]*>?/i.exec(found[0]);
    return { start: found.index, end: found.index + found[0].length, src: addressOf(attributeOf(opening, "src") ?? ""), opening };
  });
  if (!names.length || scripts.some(({ src }) => CLAYJS.test(src))) return { html, added: [], blocked: false };
  if (isBlocked(html)) return { html, added: [], blocked: true };
  const own = scripts.filter(({ src }) => ARTIFACT_SCRIPT.test(src));
  const hasData = scripts.some(({ opening }) => attributeOf(opening, "merge") === "claude" && /(?:^|\s)live(?:\s|$)/.test(attributeOf(opening, "clay") ?? ""));
  const needsData = !hasData && (names.includes("db") || names.includes("storage"));
  const bare = own.map((line) => cut(html, line)).reduceRight((text, { start, end }) => text.slice(0, start) + text.slice(end), html);
  const at = insertionPoint(bare);
  return {
    html: bare.slice(0, at) + (needsData ? DATA_LINE : "") + SCRIPT_LINE(names) + bare.slice(at),
    added: [...needsData ? ["data"] : [], ...own.length ? [] : ["script"]],
    blocked: false
  };
}
