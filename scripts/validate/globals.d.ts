// Most snippets are fragments that use a `client` created elsewhere on the
// page. Give them one; a snippet that declares its own shadows this.
import type Courier from "@trycourier/courier";

declare global {
  const client: Courier;
}
