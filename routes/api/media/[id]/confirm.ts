import { Handlers } from "$fresh/server.ts";
import { deleteObject, objectSize } from "../../../../lib/b2.ts";
import { mediaService } from "../../../../services/mediaService.ts";
import { MEDIA_LIMITS } from "../../../../types/Media.ts";
import { State } from "../../../../types/State.ts";

export const handler: Handlers<unknown, State> = {
  // Step 2 of an upload: the browser says the file is in the bucket. The
  // server checks it really is, and that it is not bigger than allowed (a
  // signed upload URL cannot enforce a size by itself).
  async POST(_req, ctx) {
    const media = await mediaService.get(ctx.params.id);
    if (!media) return Response.json({ error: "No encontrado" }, { status: 404 });
    const isOwner = ctx.state.member?.id === media.uploaderId;
    if (!isOwner && !ctx.state.isAdmin) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    let size: number | null;
    try {
      size = await objectSize(media.key);
    } catch (err) {
      console.error("media confirm: bucket error", err);
      return Response.json({ error: "No se pudo comprobar el archivo" }, {
        status: 502,
      });
    }
    if (size === null) {
      return Response.json({ error: "El archivo no ha llegado al almacén" }, {
        status: 400,
      });
    }

    const limit = media.kind === "photo"
      ? MEDIA_LIMITS.photoBytes
      : MEDIA_LIMITS.videoBytes;
    if (size > limit) {
      await deleteObject(media.key).catch(() => undefined);
      await mediaService.delete(media.id);
      return Response.json({ error: "El archivo supera el tamaño máximo" }, {
        status: 413,
      });
    }

    const updated = await mediaService.markUploaded(media.id, size);
    return Response.json({ id: media.id, approved: updated?.approved ?? false });
  },
};
