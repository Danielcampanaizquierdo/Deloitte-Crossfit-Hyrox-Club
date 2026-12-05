import { Handlers } from "$fresh/server.ts";
import { memberService } from "../../../../services/memberService.ts";
import { State } from "../../../../types/State.ts";

const DATA_URI =
  /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/;

/** Serves a member's profile photo as a real image so rankings can use a
 * plain <img> that the browser caches, instead of every island carrying the
 * photos inline. Same visibility rules as the member profile itself. */
export const handler: Handlers<unknown, State> = {
  async GET(_req, ctx) {
    const member = await memberService.getById(ctx.params.id);
    if (
      !member?.avatar || member.active === false || member.deletedAt ||
      (!member.approved && !ctx.state.isAdmin)
    ) {
      return new Response(null, { status: 404 });
    }
    const match = DATA_URI.exec(member.avatar);
    if (!match) return new Response(null, { status: 404 });

    const bytes = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));
    return new Response(bytes, {
      headers: {
        "Content-Type": match[1],
        "Content-Length": String(bytes.length),
        // Private: only logged-in members reach this route.
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
};
