import { Handlers } from "$fresh/server.ts";
import { purgeMemberByEmail } from "../../../lib/memberPurge.ts";
import { State } from "../../../types/State.ts";

const privateHeaders = { "Cache-Control": "no-store" };

export const handler: Handlers<unknown, State> = {
  // Frees an email that is held by an account nobody can see any more
  // (deleted earlier, or never approved), removing that account and its PRs.
  async POST(req, ctx) {
    if (!ctx.state.isAdmin) {
      return Response.json({ error: "Forbidden" }, {
        status: 403,
        headers: privateHeaders,
      });
    }
    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: "JSON inválido" }, {
        status: 400,
        headers: privateHeaders,
      });
    }
    const email = typeof body.email === "string" ? body.email.trim() : "";
    if (!email || email.length > 254) {
      return Response.json({ error: "Indica el email" }, {
        status: 400,
        headers: privateHeaders,
      });
    }

    const result = await purgeMemberByEmail(email);
    if (result === null) {
      return Response.json(
        { error: "No hay ninguna cuenta con ese email" },
        { status: 404, headers: privateHeaders },
      );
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
