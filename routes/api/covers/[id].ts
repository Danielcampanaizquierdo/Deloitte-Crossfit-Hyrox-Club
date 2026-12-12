import { Handlers } from "$fresh/server.ts";
import { kv } from "../../../lib/kv.ts";
import { loadCover } from "../../../lib/covers.ts";
import { State } from "../../../types/State.ts";

export const handler: Handlers<unknown, State> = {
  async GET(_req, ctx) {
    if (!/^[0-9a-f-]{36}$/.test(ctx.params.id)) {
      return new Response(null, { status: 404 });
    }
    const bytes = await loadCover(await kv, ctx.params.id);
    if (!bytes) return new Response(null, { status: 404 });
    return new Response(bytes, {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(bytes.length),
        // The id is random and a replaced cover gets a new one, so it never
        // changes under the same URL.
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
};
