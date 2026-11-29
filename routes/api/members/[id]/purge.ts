import { Handlers } from "$fresh/server.ts";
import { purgeMemberById } from "../../../../lib/memberPurge.ts";
import { State } from "../../../../types/State.ts";

const privateHeaders = { "Cache-Control": "no-store" };

export const handler: Handlers<unknown, State> = {
  // Permanent removal of one member, for an administrator only. See
  // lib/memberPurge.ts for exactly what is and is not removed.
  async POST(_req, ctx) {
    if (!ctx.state.isAdmin) {
      return Response.json({ error: "Forbidden" }, {
        status: 403,
        headers: privateHeaders,
      });
    }
    const result = await purgeMemberById(ctx.params.id);
    if (result === null) {
      return Response.json({ error: "Miembro no encontrado" }, {
        status: 404,
        headers: privateHeaders,
      });
    }
    if (result === "conflict") {
      return Response.json(
        { error: "La cuenta cambió mientras se borraba. Inténtalo de nuevo." },
        { status: 409, headers: privateHeaders },
      );
    }
    return Response.json({ success: true, ...result }, {
      headers: privateHeaders,
    });
  },
};
