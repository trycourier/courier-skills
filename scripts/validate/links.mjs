// Relative links must point at a file that exists, and a #fragment at a
// heading (GitHub's slug) or an <a id> in that file. With --external, also
// fetch every http(s) link and fail on 404 and 410; that runs on a schedule,
// not on pull requests, since it depends on other people's sites.
import fs from "node:fs";
import path from "node:path";
import GithubSlugger from "github-slugger";
import { ROOT, markdownFiles, fail, finish } from "./lib.mjs";

const external = process.argv.includes("--external");

// Lines outside fenced code blocks, with inline code blanked out.
function proseLines(src) {
  let fence = null;
  return src.split("\n").map((line) => {
    const m = line.match(/^\s*(```|~~~)/);
    if (m) {
      fence = fence ? (fence === m[1] ? null : fence) : m[1];
      return "";
    }
    return fence ? "" : line.replace(/`[^`]*`/g, (s) => " ".repeat(s.length));
  });
}

const anchorCache = new Map();
function anchors(file) {
  if (anchorCache.has(file)) return anchorCache.get(file);
  const slugger = new GithubSlugger();
  const set = new Set();
  const src = fs.readFileSync(file, "utf8");
  let fence = null;
  for (const line of src.split("\n")) {
    const f = line.match(/^\s*(```|~~~)/);
    if (f) fence = fence ? (fence === f[1] ? null : fence) : f[1];
    if (fence) continue;
    const h = line.match(/^#{1,6}\s+(.*?)\s*#*\s*$/);
    if (h) set.add(slugger.slug(h[1].replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")));
    for (const a of line.matchAll(/<a\s+(?:id|name)="([^"]+)"/g)) set.add(a[1]);
  }
  anchorCache.set(file, set);
  return set;
}

const linkRe = /\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
const urls = new Map(); // url -> first [file, line]
let count = 0;

for (const file of markdownFiles()) {
  proseLines(fs.readFileSync(file, "utf8")).forEach((line, i) => {
    for (const [, target] of line.matchAll(linkRe)) {
      count++;
      if (/^https?:\/\//.test(target)) {
        if (!urls.has(target)) urls.set(target, [file, i + 1]);
        continue;
      }
      if (/^[a-z]+:/i.test(target)) continue; // mailto: and the like
      const [p, frag] = target.split("#");
      const dest = p ? path.resolve(path.dirname(file), decodeURI(p)) : file;
      if (!fs.existsSync(dest)) {
        fail(file, i + 1, `broken link: ${target} (no such file)`);
        continue;
      }
      if (frag && dest.endsWith(".md") && !anchors(dest).has(decodeURIComponent(frag)))
        fail(file, i + 1, `broken link: ${target} (no heading #${frag} in ${path.relative(ROOT, dest)})`);
    }
  });
}

if (external) {
  // Hosts that are API endpoints or placeholders, not pages to open.
  const skip = /^https?:\/\/(api(\.eu)?\.courier\.com|localhost|127\.0\.0\.1|([a-z0-9-]+\.)?example\.(com|org))([/:]|$)|[{}<>$]/;
  const list = [...urls].filter(([u]) => !skip.test(u));
  const check = async ([url, [file, line]]) => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(url, {
          redirect: "follow",
          signal: AbortSignal.timeout(20000),
          headers: { "user-agent": "courier-skills link check" },
        });
        if (res.status === 404 || res.status === 410) return fail(file, line, `dead link: ${url} (${res.status} at ${res.url})`);
        if (res.status >= 500 && attempt === 0) continue;
        if (!res.ok) console.log(`warning: ${url} returned ${res.status}`);
        return;
      } catch (e) {
        if (attempt === 1) console.log(`warning: ${url} failed: ${e.cause?.code ?? e.message}`);
      }
    }
  };
  for (let i = 0; i < list.length; i += 8) await Promise.all(list.slice(i, i + 8).map(check));
  finish("links", `${count} links, ${list.length} external URLs fetched`);
} else {
  finish("links", `${count} links, ${urls.size} external URLs not fetched`);
}
