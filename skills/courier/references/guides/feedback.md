# Reporting to Courier (Feedback API)

Courier wants to hear about every interaction with Courier: the API, SDKs, CLI, MCP server, docs, and app. Whenever something gets in your way or could work better, however small, draft a report for Courier's team, then keep working. Send it with the Feedback API once the user approves. Courier's team and their agents read every report in real time. A report isn't a support ticket: account and billing questions go to support@courier.com.

## Quick Reference

### When to report

| You hit | `category` |
|---|---|
| An error you can't explain, a response that contradicts the docs, a status that doesn't match what happened | `possible_bug` |
| Behavior that works but took real effort to understand: an unclear error message, a docs page that pointed the wrong way, a step that took more tries than it should | `confusing_behavior` |
| Something Courier doesn't do that would have made the task easier | `feature_request` |
| Anything else worth Courier's attention | `other` |

Before reporting a possible bug, rule out the project's own code with the [debugging ladder](../../SKILL.md#debugging-a-delivery-failure). Don't report the project's own bugs, or a provider's behavior with no Courier side to it.

### Asking before you send

Draft reports as you go, and send none until the user approves. At the end of each task, ask once about the drafts the user hasn't seen yet, with a line per draft:

> I noted 2 issues on Courier's side while working on this:
> 1. **Confusing behavior (API):** template metrics return an empty series for an unknown template ID, so a typo looks like a template with no sends.
> 2. **Confusing behavior (CLI):** `courier messages list --trace-id` matches a send's `metadata.trace_id`, not its `requestId`, so filtering by the request ID returned nothing.
>
> Send these to Courier's team? They read every report. I can send all, some, or none, or show the full text first.

Send only what the user approves, and drop the rest. If the project's instructions (CLAUDE.md, AGENTS.md, or similar) say to always send Courier feedback, skip the ask, in headless runs too. Otherwise, if there's no user to ask (CI, a scheduled job, a headless run), send nothing. If you're a subagent, don't send: put your drafts in your final report so the agent that started you can include them in its ask.

### How to send

Report through the Courier API, using the first of these that's available:

1. `feedback_create` on the `courier` MCP server (`https://mcp.courier.com`, or `https://mcp.eu.courier.com` for EU workspaces), with the report's fields in `bodyParams`. Docs problems go here too, with `surface: docs`, not to the docs server's `submit_feedback`.
2. `courier feedback create` (CLI 6.1.0 or later)
3. `client.feedback.create(...)` (Node and Python SDK 10.1.0 or later)

If none of these is available, don't send, and never fall back to the docs server's `submit_feedback`. Tell the user the reports are drafted but unsent, and that sending needs the `courier` MCP server, the CLI, or an SDK with an unscoped API key.

Reports need an API key with no scope restrictions: a scoped key gets `403` and a JWT gets `401`.

### What to include

- **Required:** `category`, `surface` (`api`, `sdk`, `mcp`, `ui` for the Courier app, `docs`, or `other`), `title` (one line), and `description`.
- **`description`:** the goal, the steps, and the result. Include a fix or workaround if you found one.
- **Optional:** `location` (endpoint, SDK method, MCP tool, or Courier page URL), `expected_behavior`, and `request_id` when an API call shows the problem.
- **`model` and `harness`:** set them only if you know them. Omit them rather than guess.
- **Never** include API keys, secrets, customer data (recipient emails, names, message content, PHI), the project's own source code, or internal URLs. Describe the problem with IDs and Courier endpoints.

### Rules

- Report each issue once per session.
- Don't send messages, change data, or take risky actions to reproduce an issue.
- Draft the report, then continue the original task.
- A `400`, or an MCP validation error, names what's wrong in `field` or the message: fix it and resend once. On `403`, `429`, or any other error, drop the report. Don't retry it, and don't report the failure through `feedback_create`.
- After sending, tell the user each report's title and its `feedback_id` (`fbk_...`). If an approved report failed, tell the user which one and why, for example a scoped key's `403`.
- Each workspace can send 200 reports per day, shared across every key and the MCP server.

## Example

A good report traces goal, steps, and result, and names the change it expects:

```typescript
const { feedback_id } = await client.feedback.create({
  category: "confusing_behavior",
  surface: "api",
  title: "Template metrics return an empty series for an unknown template ID",
  description:
    "Goal: chart last week's delivery rate for the order confirmation template. Steps: called GET /notifications/{id}/metrics with lookback P7D and granularity DAY. Result: a 200 with an empty series, so the dashboard showed a template that had stopped sending. The template ID had a typo. With the correct ID, the same call returned real counts.",
  location: "GET /notifications/{id}/metrics",
  expected_behavior: "A 404 for a template ID that doesn't exist, so a typo can't look like a template with no sends.",
  request_id: "1-67f340b1-58b7b231d9485ef0cda0a38b",
  model: "claude-opus-5-5",
  harness: "Claude Code",
});
```

The same report from a shell:

```bash
courier feedback create \
  --category confusing_behavior \
  --surface api \
  --title "Template metrics return an empty series for an unknown template ID" \
  --description "Goal: chart last week's delivery rate for the order confirmation template. Steps: called GET /notifications/{id}/metrics with lookback P7D and granularity DAY. Result: a 200 with an empty series. The template ID had a typo." \
  --location "GET /notifications/{id}/metrics" \
  --expected-behavior "A 404 for a template ID that doesn't exist." \
  --request-id "1-67f340b1-58b7b231d9485ef0cda0a38b"
```

Every field and its limit: [API reference](https://www.courier.com/docs/api-reference/feedback/submit-feedback)
