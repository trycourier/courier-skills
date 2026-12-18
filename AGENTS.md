# Contributing to Courier Skills

For anyone, human or agent, editing this repo.

## One skill, one internal boundary

Everything is the `skills/courier` skill. Inside it, `references/` splits along server vs client:

- **Server-side** (most of it): sending on every channel, journeys, templates, preferences, routing, providers, delivery debugging. Lives in `references/channels/` and `references/guides/`.
- **Client-side**: rendering the in-app inbox (JWT auth, the frontend SDKs, read state, real-time). Lives in `references/inbox/`, entered via `references/inbox/rendering.md`.

Sending *to* the inbox is a channel (`references/channels/inbox.md`); *rendering* it is client work (`references/inbox/`). When unsure where something belongs, ask whether the code runs on a server or in the user's browser or device.

## Rules that keep this honest

**Every SDK call must exist.** Any `client.X.Y(...)` you write in a reference must exist in the installed `@trycourier/courier` (Node) and `trycourier` (Python) packages. Don't reconstruct signatures from memory. Read the SDK's own type definitions, or use the docs MCP (`https://www.courier.com/docs/mcp`).

**Every behavior claim needs a source.** What an endpoint returns, which status a failure gets, how a template variable resolves: confirm it in the docs, the SDK types, or a call against the API. A support reply or an old example isn't enough, since behavior changes. When the docs and the API disagree, describe what the API does.

**YAML frontmatter descriptions must be wrapped in double quotes**; an unquoted colon-space anywhere in the value makes the file unparseable and the skill silently uninstallable. Before committing a `SKILL.md`, validate the frontmatter with a strict YAML parser, not by eyeballing: `node frontmatter.mjs` in `scripts/validate` (see below).

**A skill's `name:` equals its directory name**, and `SKILL.md` stays lean (under ~4,000 tokens). Depth lives in `references/`, pulled on demand; the entry point routes, it doesn't document everything.

## What belongs in the skill

The skill is for building and debugging with Courier. Add text only if it is one of these:

- a Courier-specific trap or silent failure that an agent gets wrong without it
- routing: a **Where to Look** row, a cross-link, or one canonical example per concept

Leave out generic platform knowledge (email authentication, carrier rules, Slack or push SDK basics) and long-tail facts that are one docs search away. Product, plan, account and support questions are answered from the docs, not added here. Keep one home per fact and link to it, and prefer one line plus a docs link over a new section.

## When Courier ships an endpoint

Agents only learn what the skill routes them to. For every new public endpoint or SDK method, the same PR adds:

- a section in the reference file that owns the resource, or a new reference file
- a row in SKILL.md's **Where to Look**, in the words a user would ask with
- a row in `references/sdk-reference.md` (Node and Python)
- a row in `references/guides/cli.md` if the CLI has a command

Don't state that MCP lacks a tool as a fact anywhere in the skill. The one place for lagging coverage is `mcp.md` **Known gaps**, phrased as "check `tools/list` first, then fall back to the SDK or CLI", and remove a row as soon as the tool ships.

## With every change

- A reference file over 100 lines opens with a one-line `**Contents:**` list of its sections. When you add, rename or remove a section, update that line.
- The plugin's manifest is `.claude-plugin/plugin.json`: name, description, version, MCP servers and listing links. The Claude Directory reads it and refuses MCP servers declared in `marketplace.json`, which keeps only the marketplace entry.
- Bump `version` in `.claude-plugin/plugin.json` in every PR that changes `skills/courier/`, `.claude-plugin/` or `.mcp.json`, since installed copies only update when the version changes: a patch for corrections, a minor version for new coverage. There's no changelog file; the commit subject says what changed.
- Keep PR descriptions short: what changed and why, in a few lines.
- Run the checks before you push: `cd scripts/validate && npm ci && npm run check`. CI runs the same on every PR: frontmatter, relative links and anchors, and strict `tsc` on every TypeScript block against the SDK versions pinned in `scripts/validate/package.json`. A block may lean on names from its page (`client`, `app`, `userId`), but anything else that fails to compile is drift. When an SDK ships, bump the pin there and fix what stops compiling. Dead external links are checked weekly (`npm run links:external`).
