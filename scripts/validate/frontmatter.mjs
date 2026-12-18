// Every skills/<dir>/SKILL.md must have frontmatter that a strict YAML parser
// accepts, a `name` equal to its directory, and a double-quoted `description`
// (an unquoted colon-space makes the skill silently uninstallable). The
// plugin manifests must parse too.
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import { ROOT, fail, finish } from "./lib.mjs";

const skillsDir = path.join(ROOT, "skills");
let checked = 0;

for (const dir of fs.readdirSync(skillsDir)) {
  const file = path.join(skillsDir, dir, "SKILL.md");
  if (!fs.existsSync(file)) continue;
  checked++;
  const src = fs.readFileSync(file, "utf8");
  const m = src.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) {
    fail(file, 1, "SKILL.md must open with --- frontmatter ---");
    continue;
  }
  let data;
  try {
    data = yaml.load(m[1]);
  } catch (e) {
    fail(file, (e.mark?.line ?? 0) + 2, `frontmatter is not valid YAML: ${e.reason}`);
    continue;
  }
  if (data?.name !== dir) fail(file, 2, `name is ${JSON.stringify(data?.name)}, must equal the directory name "${dir}"`);
  if (!/^[a-z0-9-]{1,64}$/.test(data?.name ?? "")) fail(file, 2, "name must be lowercase letters, digits and hyphens, at most 64 characters");
  if (typeof data?.description !== "string" || !data.description.trim()) fail(file, 3, "description is missing");
  else if (data.description.length > 1024) fail(file, 3, `description is ${data.description.length} characters, the limit is 1024`);
  const lines = m[1].split("\n");
  const i = lines.findIndex((l) => l.startsWith("description:"));
  if (i >= 0 && !/^description: "/.test(lines[i])) fail(file, i + 2, "description must be wrapped in double quotes");
}
if (!checked) fail(skillsDir, 1, "no skills/<dir>/SKILL.md found");

for (const name of ["plugin.json", "marketplace.json"]) {
  const file = path.join(ROOT, ".claude-plugin", name);
  try {
    const json = JSON.parse(fs.readFileSync(file, "utf8"));
    if (name === "plugin.json" && !/^\d+\.\d+\.\d+$/.test(json.version ?? "")) fail(file, 1, "version must be x.y.z");
  } catch (e) {
    fail(file, 1, `not valid JSON: ${e.message}`);
  }
}

finish("frontmatter", `${checked} skill(s), 2 manifests`);
