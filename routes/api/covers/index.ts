import { Handlers } from "$fresh/server.ts";
import { kv } from "../../../lib/kv.ts";
import { COVER_MAX_BYTES, isJpeg, saveCover } from "../../../lib/covers.ts";
import { State } from "../../../types/State.ts";

/** Admin upload of an event or result cover: the raw JPEG as the body. The
 * browser has already resized it (see compressCover). */
export const handler: Handlers<unknown, State> = {
  async POST(req, ctx) {
    if (!ctx.state.isAdmin) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }
    const declared = Number(req.headers.get("content-length") ?? 0);
    if (declared > COVER_MAX_BYTES) {
      return Response.json({ error: "La foto es demasiado grande." }, {
        status: 413,
      });
    }
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.length > COVER_MAX_BYTES) {
      return Response.json({ error: "La foto es demasiado grande." }, {
        status: 413,
      });
    }
    if (!isJpeg(bytes)) {
      return Response.json({ error: "La foto no tiene un formato válido." }, {
        status: 400,
      });
    }
    const id = await saveCover(await kv, bytes);
    return Response.json({ url: `/api/covers/${id}` }, { status: 201 });
  },
};
