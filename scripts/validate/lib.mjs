// Shared helpers: find the repo's Markdown and print findings, as GitHub
// annotations when running in Actions.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function markdownFiles() {
  const walk = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) return walk(p);
      return e.name.endsWith(".md") ? [p] : [];
    });
  return [...walk(path.join(ROOT, "skills")), path.join(ROOT, "README.md"), path.join(ROOT, "AGENTS.md")];
}

export const rel = (p) => path.relative(ROOT, p);

let failures = 0;
export function fail(file, line, msg) {
  failures++;
  if (process.env.GITHUB_ACTIONS) console.log(`::error file=${rel(file)},line=${line}::${msg}`);
  else console.log(`${rel(file)}:${line}: ${msg}`);
}

export function finish(name, checked) {
  if (failures) {
    console.log(`${name}: ${failures} problem(s)`);
    process.exit(1);
  }
  console.log(`${name}: OK (${checked})`);
}
