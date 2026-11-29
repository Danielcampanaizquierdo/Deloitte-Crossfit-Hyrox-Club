import { Handlers } from "$fresh/server.ts";
import { deleteObject, presignUrl } from "../../../lib/b2.ts";
import { mediaService } from "../../../services/mediaService.ts";
import { State } from "../../../types/State.ts";

export const handler: Handlers<unknown, State> = {
  // Download: redirects to a short-lived signed link that forces a save-as.
  async GET(_req, ctx) {
    const media = await mediaService.get(ctx.params.id);
    const viewerId = ctx.state.member?.id;
    const allowed = media && media.uploaded &&
      (media.approved || ctx.state.isAdmin || media.uploaderId === viewerId);
    if (!media || !allowed) {
      return Response.json({ error: "No encontrado" }, { status: 404 });
    }
    const ext = media.key.split(".").pop() ?? "";
    const name = `club-${media.id.slice(4, 12)}.${ext}`;
    const url = await presignUrl("GET", media.key, {
      expiresIn: 300,
      downloadName: name,
    });
    return new Response(null, {
      status: 302,
      headers: { Location: url, "Cache-Control": "no-store" },
    });
  },

  // The administrator can remove anything; a member only their own files.
  async DELETE(_req, ctx) {
    const media = await mediaService.get(ctx.params.id);
    if (!media) return Response.json({ error: "No encontrado" }, { status: 404 });
    const isOwner = ctx.state.member?.id === media.uploaderId;
    if (!ctx.state.isAdmin && !isOwner) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }
    try {
      await deleteObject(media.key);
    } catch (err) {
      console.error("media delete: bucket error", err);
      return Response.json(
        { error: "No se pudo borrar el archivo del almacén" },
        { status: 502 },
      );
    }
    await mediaService.delete(media.id);
    return Response.json({ success: true });
  },
};
