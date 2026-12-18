# Elemental Content Format

Elemental is Courier's JSON-based templating language. It defines the `content` payload used in both inline sends and stored templates.

> Template lifecycle (create, publish, versions, the end-to-end example) is in [templates.md](./templates.md); the translation workflow is in [localization.md](./localization.md).

**Contents:** [Quick Reference](#quick-reference) · [Structure](#structure) · [Element Types](#element-types) · [Control Flow](#control-flow) · [Localization](#localization) · [Related](#related)

## Quick Reference

### Rules
- Every Elemental payload has exactly two required top-level fields: `version` and `elements`.
- `version` is always `"2022-01-01"` (the only supported version).
- The shorthand `{ title, body }` (ElementalContentSugar) only works for **inline sends**. Never for template creation via the API.
- **Wrap stored template content in `channel` elements**, one per channel. Create rejects flat top-level elements with a `400`. `replace` and `putContent` still store them, but Design Studio can't open the result, so wrap on every write. Inline sends need no `channel` wrapper.
- When `channel` elements appear at the top level, **every** top-level sibling must also be a `channel` element.
- Control flow (`if`, `loop`, `ref`, `channels`) works on any element type. For a subject or title that changes with the data, put the condition inside the `meta` element's `title` (see [meta](#meta)).
- Examples write variables as `{{data.field}}`, the way templates read send data. Inline `message.content` reads data at the root, so drop the prefix there ([templates.md](./templates.md#variables)).

### Common Mistakes
- Nesting `channel` elements inside other `channel` elements (they must be top-level siblings).
- Using `loop` without a `group` wrapper when you need to repeat multiple elements per item.
- Placing `raw` provider payloads outside a `channel` element.

---

## Structure

### ElementalContentSugar (Inline Sends Only)

`{ "title": "Welcome!", "body": "Thanks for signing up." }` converts to a `meta` element (title) and a `text` element (body).

Both `title` and `body` are required, even for SMS, which sends only the body. For a body-only message on a channel that would show a title, use one `text` element in the full form instead.

### Base Element Properties

All element types share these optional properties:

| Property | Type | Description |
|----------|------|-------------|
| `channels` | `string[]` | Restrict this element to specific channels (e.g., `["email", "push"]`) |
| `ref` | `string` | Tag the element with a name for cross-element references |
| `if` | `string` \| structured condition array | JavaScript expression against the message (`data.*`); the element renders only when truthy. The SDK types only the string form |
| `loop` | `string` | Path to an array, element renders once per item |

---

## Element Types

### meta

Sets the notification title (email subject line, push notification title).

```json
{ "type": "meta", "title": "Order #{{data.order_id}} Confirmed" }
```

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `title` | `string` | No | Title displayed by channels that support it |

**One `meta` per channel, with any condition inside `title`.** Each `channel` element holds one `meta`, and that's the subject or title Design Studio shows and keeps on save. For a subject that changes with the data, branch inside `title` with `condition`, and repeat the branch in each locale's `title`:

```json
{ "type": "meta",
  "title": "{{#if (condition data.use_case \"==\" \"limit_increase\")}}Your limit increase is ready{{else}}Your offer is ready{{/if}}",
  "locales": { "fr": { "title": "{{#if (condition data.use_case \"==\" \"limit_increase\")}}Votre augmentation de limite est prête{{else}}Votre offre est prête{{/if}}" } } }
```

Chain more cases with `{{else if (condition data.use_case "==" "…")}}`. The same pattern works for push and Inbox titles, and a Design Studio save keeps a Handlebars title written through the API unchanged (verified on email and push). In inline content the condition is `(condition use_case "==" "limit_increase")`.

### text

Body text content with optional formatting.

```json
{ "type": "text", "content": "Hi {{data.name}}, welcome to the platform.", "align": "left" }
```

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `content` | `string` | Yes* | Text content (supports `{{variables}}`). *Either `content` or `elements` |
| `align` | `"left"` \| `"center"` \| `"right"` | No | Text alignment. Defaults to `"left"`; include it explicitly to avoid ambiguity across renderers |
| `text_style` | `"text"` \| `"h1"` \| `"h2"` \| `"h3"` \| `"subtext"` | No | Heading level or subtext |
| `background_color` | `string` | No | Background for the whole block, e.g. `"#FFF4E5"`. This is how to put a background behind text. Applies to email; Inbox shows the text without it |
| `padding` | `string` | No | Space inside the block, e.g. `"12px 16px"`. Pair it with `background_color`. Applies to email |

**Styled text:** for color, bold, and other rich styling, `text` takes nested children via `elements` (instead of `content`), with the styling carried on the `string`/`link` children. This form works everywhere: inline sends and stored templates.

```json
{ "type": "text", "align": "left", "elements": [
    { "type": "string", "content": "Available now", "color": "#006B56", "bold": true }
] }
```

Styling properties on `string`/`link` children:

| Property | Type | Description |
|----------|------|-------------|
| `color` | `string` | CSS text color |
| `bold` | `boolean` | Apply bold |
| `italic` | `boolean` | Apply italic |
| `strikethrough` | `boolean` | Apply strikethrough |
| `underline` | `boolean` | Apply underline |

Put these on the `string`/`link` children, which is where they render on inline sends and stored templates alike. If you set them on the `text` element itself, `POST /send` accepts them but renders the text unstyled, and the Templates API rejects them.

### action

Clickable button or link.

```json
{
  "type": "action",
  "content": "Reset Password",
  "href": "https://example.com/reset?token={{data.token}}",
  "style": "button",
  "align": "center",
  "background_color": "#1a73e8"
}
```

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `content` | `string` | Yes | Button/link label |
| `href` | `string` | Yes | Target URL |
| `style` | `"button"` \| `"secondary"` \| `"tertiary"` \| `"link"` | No | `button` (default) is filled, `secondary` outlined, `tertiary` the quietest, `link` inline text. Each channel draws them as closely as it can. |
| `align` | `"center"` \| `"left"` \| `"right"` \| `"full"` | No | Alignment (default: `"center"`) |
| `background_color` | `string` | No | The fill for `button`; the border and label for `secondary`; for `tertiary`, the label (underlined in email) and the fill in the Inbox |

`/send` accepts an `action_id` on an action, but no channel receives it: a Slack button gets the `action_id` Slack generates. Leave it out.

### image

Embedded image with optional link.

```json
{
  "type": "image",
  "src": "https://example.com/product.jpg",
  "alt_text": "Product photo",
  "width": "300px",
  "href": "https://example.com/products/123",
  "align": "center"
}
```

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `src` | `string` | Yes | Image URL |
| `href` | `string` | No | Link URL when image is clicked |
| `alt_text` | `string` | No | Alt text for accessibility |
| `width` | `string` | No | CSS width (e.g., `"300px"`, `"50%"`) |
| `align` | `"center"` \| `"left"` \| `"right"` | No | Image alignment |

### channel

Channel-specific content branches. When present at the top level, **all** sibling elements must also be `channel` elements.

```json
{
  "type": "channel",
  "channel": "email",
  "elements": [
    { "type": "meta", "title": "Order #{{data.order_id}} Confirmed" },
    { "type": "text", "content": "Full order details with images and tracking.", "align": "left" },
    { "type": "action", "content": "Track Order", "href": "{{data.tracking_url}}" }
  ]
}
```

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `channel` | `string` | Yes | Channel name: `"email"`, `"push"`, `"sms"`, `"inbox"`, `"direct_message"`, a provider like `"slack"` or `"msteams"` (not `"teams"`), or `"default"` (for every channel without its own block) |
| `elements` | `array` | No | Nested elements for this channel |
| `raw` | `object` | No | Raw provider-specific payload (required if `elements` is omitted) |

**`inbox` is a valid value and Design Studio writes it.** A template built in the designer for the in-app inbox stores `{ "type": "channel", "channel": "inbox", "elements": [...] }`, so wrap inbox content the same way. Channel-wrapped is the expected shape, not malformed.

**SDK typing gap.** From `@trycourier/courier` 10.5.0 the Node types cover `text` (styled `elements` included), `meta`, `channel`, `image`, `action`, `divider`, `quote`, `list` and `html`, and a `locales` entry takes `content`, `title`, `href`, `src`, `elements` and `raw`. There is still no `group`, `columns`, `jsonnet` or `comment` node, and `meta` and `image` have no `locales` field, so those fail to compile even though they're documented (and Design Studio produces `group`). Keep the shape and cast that node: `{ type: "group", ... } as unknown as Courier.ElementalNodeNonChannel`. A `// @ts-expect-error` above its `type` line isn't enough once the node has `elements`: TypeScript reads it as a `list` and reports `Type '"text"' is not assignable to type '"list-item"'` on a child line the comment doesn't cover. Python accepts them at runtime. Don't drop an element to satisfy the compiler. To repeat a line per item, a `list` with a looped `list-item` is typed and needs no cast. A type error on `list`, styled `text` or a locale's `title` means an SDK older than 10.5.0, and one on a channel's own `elements` means older than 9.12.0, so upgrade. See [inbox.md](../channels/inbox.md#elemental-content-for-inbox).

#### The channel element vs the three other places a channel is named

Four different fields can name a channel, and they are not alternatives to each other. The Elemental `channel` element selects **content**. Two of the others affect **delivery**. The fourth, `channel` on a journey `send` node, affects **nothing at delivery time** and is only a reporting label.

| Where | Selects | Documented in |
|---|---|---|
| Elemental `channel` element | Which content block **renders** for a channel | This section |
| `channel` on `POST /journeys/{id}/templates` | The journey-scoped template's delivery channel | [journeys.md](./journeys.md) |
| `channel` on a journey `send` node | Nothing at delivery time. An **analytics label only** | [journeys.md](./journeys.md#send-node-options) |
| `routing` / a routing strategy on the message | Which channels are **eligible**, and in what order | [routing-strategies.md](./routing-strategies.md) |

They don't override one another because they answer different questions. Routing picks the delivery channel, then rendering picks the matching content branch. A `channel` element for a channel that routing never selects never renders. To cover delivery channels with no block of their own, add a `"channel": "default"` block.

**Elemental blocks or raw HTML.** For email, a channel element carries either `elements` (Elemental blocks) or `raw` (your own HTML or MJML). Both render and both show in Design Studio, but only Elemental blocks are editable there with the drag-and-drop editor. Raw HTML has to be edited as HTML. Default to Elemental blocks unless the design needs markup the block set cannot express, and treat `raw` as a deliberate choice to give up in-app editing.

**Declare the Handlebars transformer on `raw.html`.** `{{variables}}` in `raw.html` resolve only when the channel's `raw` carries `"transformers": ["handlebars"]` (`["handlebars", "mjml"]` for MJML). A `meta` element still sets the subject:

```json
{ "type": "channel", "channel": "email", "raw": { "html": "<p>Hi {{profile.first_name}}</p>", "transformers": ["handlebars"] } }
```

Leave `raw.subject` out when the subject has variables: it's used as written and wins over `meta`.

### divider

Visual separator between content sections.

```json
{ "type": "divider" }
```

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `color` | `string` | No | CSS color for the line (e.g., `"#eee"`) |

### quote

Blockquote for highlighted text or testimonials.

```json
{
  "type": "quote",
  "content": "The best notification platform we've used.",
  "border_color": "#1a73e8",
  "text_style": "text"
}
```

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `content` | `string` | Yes | Quote text |
| `align` | `"center"` \| `"left"` \| `"right"` \| `"full"` | No | Alignment |
| `border_color` | `string` | No | CSS border color |
| `text_style` | `"text"` \| `"h1"` \| `"h2"` \| `"h3"` \| `"subtext"` | No | Text styling. Leave it out for the default quote style |

### group

Container element for applying control flow (`if`, `loop`) to multiple elements at once.

```json
{
  "type": "group",
  "if": "data.items.length > 0",
  "elements": [
    { "type": "text", "content": "Your items:", "text_style": "h2", "align": "left" },
    { "type": "divider" }
  ]
}
```

A `group` renders its `elements` array but adds no visual output itself.

### columns / column

Multi-column layouts for email and other rich channels.

```json
{
  "type": "columns",
  "elements": [
    {
      "type": "column",
      "width": "40%",
      "elements": [
        { "type": "image", "src": "{{data.product_image}}", "alt_text": "Product" }
      ]
    },
    {
      "type": "column",
      "width": "60%",
      "elements": [
        { "type": "text", "content": "**{{data.product_name}}**", "align": "left" },
        { "type": "text", "content": "${{data.price}}", "align": "left" }
      ]
    }
  ]
}
```

`columns` contains `column` children. Each `column` has a `width` (CSS percentage or pixel value) and its own `elements` array.

`column` also takes card styling and `columns` takes a `gap`, so cards, card grids and full-width panels build from native blocks:

| Property | On | Type | Description |
|----------|----|------|-------------|
| `gap` | `columns` | `string` | Gutter between columns (e.g., `"12px"`) |
| `background_color` | `column` | `string` | Card fill color |
| `padding` | `column` | `string` | Space inside the card (e.g., `"18px"`) |
| `border_radius` | `column` | `string` | Rounded corners (e.g., `"14px"`) |
| `border_color` | `column` | `string` | Border color |
| `border_width` | `column` | `string` | Border width |
| `vertical_align` | `column` | `"top"` \| `"middle"` \| `"bottom"` | Vertical alignment of the column's content |

```json
{ "type": "columns", "gap": "12px", "elements": [
  { "type": "column", "width": "50%", "background_color": "#EEF9F7", "padding": "18px", "border_radius": "14px",
    "elements": [{ "type": "text", "content": "**42%** faster onboarding", "align": "center" }] },
  { "type": "column", "width": "50%", "background_color": "#EEF9F7", "padding": "18px", "border_radius": "14px",
    "elements": [{ "type": "text", "content": "**3×** more engagement", "align": "center" }] }
] }
```

`gap` doesn't require narrower columns: equal widths plus a gap render correctly. A single 100%-width styled column makes a full-width panel aligned with the email's content column. Borders go on `column` (`border_color`/`border_width`).

### list / list-item

Ordered and unordered lists with nesting support (up to 5 levels deep).

```json
{
  "type": "list",
  "list_type": "unordered",
  "elements": [
    { "type": "list-item", "elements": [{ "type": "string", "content": "Email notifications configured" }] },
    { "type": "list-item", "elements": [{ "type": "string", "content": "SMS provider connected" }] },
    { "type": "list-item", "elements": [{ "type": "string", "content": "Push tokens registered" }] }
  ]
}
```

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `list_type` | `"ordered"` \| `"unordered"` | Yes | Numbered or bulleted |
| `elements` (on `list`) | `array` | Yes | `list-item` elements only |
| `elements` (on `list-item`) | `array` | Yes | The item's content: `string`, `link`, `img`, or a nested `list` |

### html

Raw HTML for formatting the other elements can't express. Renders in email only, as one block inside the brand's layout: write a fragment, since a doctype, `<meta>` tags, and HTML comments (Outlook conditionals included) are removed. For a complete HTML email, use the channel's `raw.html` ([channel](#channel)). Variables work (`{{data.order_id}}`), and so do Handlebars helpers such as `{{#each}}`. There is no `json` helper: `{{json x}}` fails the render with `Missing helper`. Put loops here or use `loop` on an element (see [Iteration](#iteration-loop)), never `{{#each}}` in a text element, which renders but can't be edited in the designer. The exception is an object, such as a journey batch's `batch.categories`, since `loop` only takes arrays. `$.item` is loop syntax for `loop`, not Handlebars.

```json
{
  "type": "html",
  "content": "<table style=\"width:100%\"><tr><td>Item</td><td>Qty</td><td>Price</td></tr></table>"
}
```

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `content` | `string` | Yes | Raw HTML markup |

### jsonnet

`{ "type": "jsonnet", "template": "<Jsonnet source>" }`: evaluated to JSON at render time.

It renders on Slack, Microsoft Teams and webhooks only; every other channel skips it. Route the send to one of those channels (for example `routing: { method: "single", channels: ["slack"] }`): with no routing the send follows the workspace's default routing, which can pick email, where jsonnet renders nothing. In Slack the template evaluates to a Block Kit block such as `{ type: "section", text: { type: "mrkdwn", text: "..." } }`, or to an array, which adds one block per item. On webhooks only the first block becomes the payload, so make jsonnet the only element there. Read send data with `data("path")` (a second argument is the default) and the profile with `profile("path")`. Bare `data.x` fails, because `data` is a function there.

### comment

`{ "type": "comment", "comment": "Author note" }`: never renders. An optional `object` field holds structured notes.

---

## Control Flow

Control flow properties work on any element type, including `group` containers.

### Conditional Rendering (`if`)

The `if` expression is JavaScript, evaluated at render time against the message, with send data under `data.*`. `===`, `==` and `!==` all work.

```json
{
  "type": "text",
  "content": "As a premium member, you get early access.",
  "align": "left",
  "if": "data.tier === 'premium'"
}
```

Write the condition as plain JavaScript on `data.*`, in template and inline sends alike. `{{ }}` isn't evaluated inside `if`. A name that isn't defined there, such as a bare `tier` or `message.data.tier`, stops the send with a `js-block: … is not defined` render error, so guard nested paths: `data.order && data.order.items && data.order.items.length > 0`. For a conditional subject, see [meta](#meta).

### Iteration (`loop`)

Repeat an element for each item in an array. Use `{{$.item}}` for the current item and `{{$.index}}` for the zero-based index:

```json
{
  "type": "group",
  "loop": "data.products",
  "elements": [
    {
      "type": "text",
      "content": "{{$.item.name}} — ${{$.item.price}}",
      "align": "left"
    }
  ]
}
```

### Element References (`ref`)

Tag an element and reference it from another:

```json
[
  { "type": "text", "content": "Welcome back!", "align": "left", "ref": "greeting" },
  {
    "type": "text",
    "content": "Since you're here, check out what's new.",
    "align": "left",
    "if": "refs.greeting.visible"
  }
]
```

### Channel Filtering (`channels`)

Show an element only on some channels without a `channel` container: add `"channels": ["email"]` to the element.

The values are channel names: `email`, `push`, `sms`, `inbox`, `direct_message`. Slack and Teams are both `direct_message` here, and a provider name such as `"slack"` never matches, so the element silently disappears. For content that differs per provider, use top-level `channel` elements, which do accept provider names.

---

## Localization

Elements carry translations in a `locales` map keyed by locale code (`"locales": { "es": { "content": "¡Bienvenido!" } }`). Which fields each element type can translate, how Courier picks the locale, and how to write translations (`putLocale`): [localization.md](./localization.md).

## Related

- [Templates](./templates.md), template lifecycle (create, publish, version, archive) and inline-vs-templated decisions
- [Multi-Channel](./multi-channel.md), routing strategies for the top-level `channel` elements
- [Elemental Overview](https://www.courier.com/docs/design/elemental/overview), official reference
- [Elements Reference](https://www.courier.com/docs/design/elemental/elements/text), one page per element type, starting with `text`
