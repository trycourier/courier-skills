// Compile every ```typescript / ```ts / ```tsx block in skills/ with strict
// tsc against the pinned @trycourier/courier and @trycourier/courier-react.
//
// Each block is its own module. Many are fragments that lean on names from
// the surrounding page (`app`, `userId`, an Express `req`), so these are let
// through: a name that isn't defined (except a React hook such as
// useEffect, which must be imported), a callback parameter that is implicitly `any` because its
// framework isn't installed, and an import of a package we don't install.
// Everything else fails, which is what catches a call or a shape that has
// drifted from the SDK.
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { ROOT, markdownFiles, rel, fail, finish } from "./lib.mjs";

const HERE = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(HERE, ".snippets");
const INSTALLED = /^(@trycourier\/courier(-react)?|react|react-dom)(\/|$)/;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const blocks = new Map(); // snippet path -> { md, fenceLine }
for (const md of markdownFiles().filter((f) => rel(f).startsWith("skills/"))) {
  const lines = fs.readFileSync(md, "utf8").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^```(typescript|ts|tsx)\s*$/);
    if (!m) continue;
    let j = i + 1;
    while (j < lines.length && !/^```\s*$/.test(lines[j])) j++;
    const name = `${rel(md).replace(/[\\/.]/g, "_")}_L${i + 1}.${m[1] === "tsx" ? "tsx" : "ts"}`;
    const file = path.join(OUT, name);
    fs.writeFileSync(file, lines.slice(i + 1, j).join("\n") + "\nexport {};\n");
    blocks.set(file, { md, fenceLine: i + 1 });
    i = j;
  }
}

const config = ts.parseJsonConfigFileContent(ts.readConfigFile(path.join(HERE, "tsconfig.json"), ts.sys.readFile).config, ts.sys, HERE);
const program = ts.createProgram([...blocks.keys(), path.join(HERE, "globals.d.ts")], config.options);

const REACT_HOOK = /name '(use(State|Effect|LayoutEffect|Ref|Callback|Memo|Context|Reducer|Id|Transition|DeferredValue|SyncExternalStore))'/;
const TOLERATED = new Set([
  2304, // Cannot find name
  2552, // Cannot find name, did you mean
  18004, // No value exists in scope for the shorthand property
  7006, // Parameter implicitly has an 'any' type
  7031, // Binding element implicitly has an 'any' type
]);

for (const d of ts.getPreEmitDiagnostics(program)) {
  const text = ts.flattenDiagnosticMessageText(d.messageText, " ");
  const block = d.file && blocks.get(path.resolve(d.file.fileName));
  if (!block) {
    fail(path.join(HERE, "tsconfig.json"), 1, `TS${d.code}: ${text}`);
    continue;
  }
  if (TOLERATED.has(d.code) && !REACT_HOOK.test(text)) continue;
  if (d.code === 2307 && !INSTALLED.test(text.match(/module '([^']+)'/)?.[1] ?? "")) continue;
  const { line } = d.file.getLineAndCharacterOfPosition(d.start ?? 0);
  fail(block.md, block.fenceLine + line + 1, `TS${d.code}: ${text}`);
}

finish("snippets", `${blocks.size} TypeScript blocks`);
