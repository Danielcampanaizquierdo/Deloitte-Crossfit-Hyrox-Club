import { Handlers } from "$fresh/server.ts";
import { mediaService } from "../../../../services/mediaService.ts";
import { State } from "../../../../types/State.ts";

export const handler: Handlers<unknown, State> = {
  async POST(_req, ctx) {
    if (!ctx.state.isAdmin) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }
    const media = await mediaService.approve(ctx.params.id);
    if (!media) return Response.json({ error: "No encontrado" }, { status: 404 });
    return Response.json({ id: media.id, approved: true });
  },
};
