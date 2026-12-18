# Courier MCP Servers

**Contents:** [Two servers. Pick by what you need](#two-servers-pick-by-what-you-need) · [API MCP Server](#api-mcp-server) · [Quick Reference](#quick-reference) · [Installation](#installation) · [Available Tools](#available-tools) · [Error Handling](#error-handling) · [Known gaps](#known-gaps) · [Related](#related)

## Two servers. Pick by what you need

| | **API MCP** | **Docs MCP** |
|---|---|---|
| URL | `https://mcp.courier.com`, or `https://mcp.eu.courier.com` for EU workspaces | `https://www.courier.com/docs/mcp` |
| Auth | API key (required) in `api_key`, `Authorization: Bearer`, or `x-api-key` | **None**, public docs |
| Purpose | **Do things**: send, manage templates, journeys, profiles, preferences | **Look things up**: search docs, read pages, read the OpenAPI specs |
| Tools | ~170, all listed in the docs: [All tools](https://www.courier.com/docs/resources/mcp/tools#all-tools) | `search_courier`, `query_docs_filesystem_courier` |
| Reach for it when | You're operating on a workspace | You need semantics, a parameter shape, or a page you can't name |

Most agent sessions want **both**: the docs MCP to learn the correct shape, the API MCP to execute it.

### Docs MCP

Auto-provisioned by Mintlify for the docs site, nothing to configure. Install:

```bash
claude mcp add --transport http courier-docs https://www.courier.com/docs/mcp
```

- **`search_courier`**: semantic search over every docs page and the OpenAPI specs (~20k tokens a call). Use it when you don't know where to look.
- **`query_docs_filesystem_courier`**: shell-style `head`/`grep`/`ls`/`tree` over the whole docs site (~2k tokens a page). Prefer it once you know the path.

When to use which source, including the cheaper `.md` page fetch: [Verifying Against Live Sources](../../SKILL.md#verifying-against-live-sources).

---

## API MCP Server

> Tools are generated from the API spec, so names and parameters change as Courier ships. **The server's live `tools/list` wins over this file**, and the docs list every tool: [All tools](https://www.courier.com/docs/resources/mcp/tools#all-tools). An advertised tool doesn't prove its endpoint still exists: if a tool returns a `404` or route error, check the [API reference](https://www.courier.com/docs/api-reference/) before assuming you called it wrong.

## Quick Reference

### Rules
- Auth via the `api_key` header, `Authorization: Bearer <key>`, or `x-api-key`, with a key from [Platform → API Keys](https://app.courier.com/settings/api-keys) in the environment the agent should act on. Use a dedicated key per environment for production or CI
- **EU workspaces use `https://mcp.eu.courier.com`**, in every install snippet below. The two servers have the same tools; `mcp.courier.com` calls the US API, so an EU key fails there
- Every API operation has a tool, named after the SDK method (`client.messages.retrieve()` is `messages_retrieve`). If a tool you need isn't in `tools/list`, the endpoint is newer than the server (see [Known gaps](#known-gaps)): use the SDK, CLI, or REST
- After setup, confirm with one read call (`notifications_list` or `messages_list`). Don't write to a workspace only to verify setup
- Qualify tool names with the server name (e.g. `courier:messages_list`) in prompts and docs
- **Every tool except `send_message` was renamed on 2026-12-08** (`list_messages` became `messages_list`, `create_preview_run` became `notifications_previews_runs_create`). Update allow rules and saved prompts that use the old names
- **Arguments go in wrappers**: `pathParams` (ids in the URL), `queryParams` (filters, paging) and `bodyParams` (the request body), plus a top-level `idempotencyKey` (and `idempotencyExpiration`) on the tools whose route accepts one, such as `send_message`, `notifications_create`, `journeys_invoke` and most publish tools. `bulk_create_job` and `broadcasts_send`, for example, take none. A tool has only the wrappers its route needs. Parameter names follow the API path and mix casing (`deviceSetId`, `previewRunId` next to `user_id`, `section_id`), so read each tool's `inputSchema`. Flat arguments such as `{ "id": "nt_..." }` are refused with a `-32602` validation error
- **Large results are cut.** A result over 256 KiB (512 KiB for a single message, template or journey, its content, and template metrics) keeps what fits and adds a `truncation` notice. Its `resume` field says what to do about the dropped records. What happens to a cut list's cursor depends on the tool:
  - **Tools that take `limit`** (such as `brands_list` and `notifications_list`) drop the next-page cursor, because following it would skip the dropped records. `truncation.cursorRemoved` is `true`, and `paging.more: true` with no cursor means the list goes on, not that it ended. Read the same page again with a lower `limit`. A page that fits whole comes back with a cursor that is safe to follow
  - **Tools with no `limit`** (such as `messages_list`, `lists_list` and `providers_list`) keep the cursor and set `truncation.cursorSkipsDropped` to `true`. Following it reads the rest of the list but never returns the dropped records. Reach those by narrowing the query with the tool's filters (for `messages_list`: `queryParams.recipient`, `traceId`, `status` or `enqueued_after`), or report them as missing
- MCP and the [CLI](./cli.md) cover substantially the same surface with the same key. Pick MCP inside an MCP-capable editor or agent, the CLI for shell-only environments, pipelines, and CI/CD

---

## Installation

### Cursor

In Cursor, go to **Cursor > Cursor Settings > Tools & Integrations > MCP Tools > New MCP Server**, then add:

```json
{
  "mcpServers": {
    "courier": {
      "url": "https://mcp.courier.com",
      "headers": {
        "api_key": "YOUR_COURIER_API_KEY"
      }
    }
  }
}
```

Or use the one-click install: [Install MCP Server](https://cursor.com/en/install-mcp?name=courier&config=eyJ1cmwiOiJodHRwczovL21jcC5jb3VyaWVyLmNvbSIsImhlYWRlcnMiOnsiYXBpX2tleSI6IlhYWFgifX0%3D), after installing, open **Cursor Settings > MCP** and replace `XXXX` with your actual Courier API key.

Works best with Agent mode enabled (in the Cursor chat input, select "Agent" instead of "Ask" or "Edit").

### Claude Code

```bash
claude mcp add --transport http courier https://mcp.courier.com --header api_key:YOUR_COURIER_API_KEY
```

### Codex

Add this to `~/.codex/config.toml`, then restart Codex. `codex mcp add` can't set custom headers, so edit the file directly.

```toml
[mcp_servers.courier]
url = "https://mcp.courier.com"
http_headers = { "api_key" = "YOUR_COURIER_API_KEY" }
```

### Claude Desktop, Windsurf, VSCode

Each takes the same URL and `api_key` header in its MCP config. Claude Desktop sends the header through the `mcp-remote` bridge: `"command": "npx", "args": ["-y", "mcp-remote", "https://mcp.courier.com", "--header", "api_key: YOUR_COURIER_API_KEY"]`. Exact config for each editor: [courier.com/docs/resources/mcp](https://www.courier.com/docs/resources/mcp).

### Calling Courier MCP from your own agent

Point any MCP client at `https://mcp.courier.com` with the key in any of the three auth headers above. In the Claude Messages API connector, set `authorization_token` to the key. In Claude Managed Agents, store it in a vault as a `static_bearer` credential for that URL. Full setup: [courier.com/docs/resources/mcp](https://www.courier.com/docs/resources/mcp).

## Available Tools

Call the server's `tools/list` for exact names and parameters, or see the docs' [All tools](https://www.courier.com/docs/resources/mcp/tools#all-tools). Each tool is named after its SDK method: `client.messages.retrieve()` is `messages_retrieve`, `client.send.message()` is `send_message`. What the names don't tell you:

| Area | Know this |
|------|-----------|
| Sending | `send_message` does every message send: inline `bodyParams.message.content`, a template in `bodyParams.message.template`, or a list in `bodyParams.message.to.list_id`. Broadcasts use the `broadcasts_*` tools |
| Delivery debugging | `messages_list` (filter with `queryParams.recipient` or `queryParams.traceId`) → `messages_retrieve` → `messages_history` → `messages_content`: the same ladder as the [CLI](./cli.md#debugging-workflow). The list, retrieve and history results carry a reduced set of fields; `messages_content` has the rendered output |
| Templates | `notifications_publish` publishes the draft or a past version. `notifications_put_locale` writes one locale and merges ([localization.md](./localization.md)). `notifications_get_metrics` follows [metrics.md](./metrics.md)'s window rules |
| Device Preview | `notifications_previews_runs_create` is billed per device ([device-preview.md](./device-preview.md)) |
| Journeys | `journeys_create` takes a trigger and an exit only and makes a DRAFT unless `bodyParams.state` is `PUBLISHED`; add send nodes with `journeys_replace` once the journey's templates exist. Publish each template with `journeys_templates_publish` (or create it published) before `journeys_publish`, which doesn't publish them. On every `journeys_templates_*` tool, `pathParams.templateId` is the **journey** id; where there is a `pathParams.notificationId`, that is the template id ([journeys.md](./journeys.md)) |
| Preferences and digests | `workspace_preferences_list_logs` lists preference changes. Set a topic's digest with `bodyParams.digest` on `workspace_preferences_topics_create` / `workspace_preferences_topics_replace` (both take `pathParams.section_id`). Move a user onto a schedule with `bodyParams.topic.digest_schedule_id` on `users_preferences_update_or_create_topic`. `digests_schedules_release` releases a whole schedule (`pathParams.schedule_id`); `workspace_preferences_topics_release_digest` releases one recipient and topic (`pathParams.section_id` and `topic_id`, `bodyParams.user_id`) |
| Bulk | `bulk_create_job` (`bodyParams.message.event` required) → `bulk_add_users` → `bulk_run_job`, in that order ([bulk.md](./bulk.md)) |
| Providers | `providers_update` replaces the whole config and clears any field you omit. To change one setting, use `providers_patch` (JSON Patch) ([providers.md](./providers.md#update-part-of-a-config-patch)) |
| Translations | `translations_retrieve` / `translations_update` are workspace `.po` strings for `{{t}}`, not template translations |
| Feedback | `feedback_create` sends a report to Courier's team, not a support ticket. Call it only after the user approves the report. It needs a key with no scope restrictions and shares the workspace's 200-a-day limit with the REST endpoint ([feedback.md](./feedback.md)) |

## Error Handling

Tool errors come back as `{ "error": true, "status": 404, "message": "Profile not found" }`, carrying the API's HTTP status. A `403` is an invalid key, or a valid one without access to the resource: check the key's environment and scope. An HTTP `401` before any tool runs means no key arrived, usually a misnamed header (`Authorization` without `Bearer`, or `api-key`).

An `MCP error -32602: Input validation error` is different: the arguments didn't match the tool's schema, so the call never reached the API. The message names the problem (`expected object, received undefined at pathParams`, `Unrecognized key: "id"`). Fix the arguments against the tool's `inputSchema` and call again.


## Known gaps

Check `tools/list` first; coverage grows as Courier ships. When a tool or parameter you need is not
there, use the SDK, CLI, or REST.

An absent tool is a possible gap, not proof the endpoint doesn't exist. Check the [API reference](https://www.courier.com/docs/api-reference/).

## Related

- [CLI](./cli.md) - Shell-based alternative for environments without MCP support
- [Quickstart](./quickstart.md) - Send your first notification with SDK, CLI, or curl
- [Reliability](./reliability.md) - Idempotency keys and retry patterns
- [Patterns](./patterns.md) - Reusable code patterns for common notification tasks

Documentation: [courier.com/docs/resources/mcp](https://www.courier.com/docs/resources/mcp)
