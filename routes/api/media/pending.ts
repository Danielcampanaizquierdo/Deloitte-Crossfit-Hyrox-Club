import { Handlers } from "$fresh/server.ts";
import { b2Config } from "../../../lib/b2.ts";
import { mediaService } from "../../../services/mediaService.ts";
import { State } from "../../../types/State.ts";
import { toView } from "../../../lib/mediaView.ts";

export const handler: Handlers<unknown, State> = {
  // Everything waiting for review, for the administrator.
  async GET(_req, ctx) {
    if (!ctx.state.isAdmin) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }
    if (!b2Config()) return Response.json([]);
    const pending = await mediaService.listPending();
    return Response.json(await Promise.all(pending.map((m) => toView(m, null))));
  },
};
