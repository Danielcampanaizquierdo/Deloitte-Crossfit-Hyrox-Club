import { Handlers } from "$fresh/server.ts";
import { resultService } from "../../../services/resultService.ts";
import { COVER_URL } from "../../../lib/covers.ts";
import { State } from "../../../types/State.ts";

export const handler: Handlers<unknown, State> = {
  // Approved results, most recent first.
  async GET(_req, _ctx) {
    const results = await resultService.getApproved();
    return Response.json(
      results.sort((a, b) =>
        new Date(b.date).getTime() - new Date(a.date).getTime()
      ),
    );
  },

  async POST(req, ctx) {
    if (!ctx.state.isAdmin) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }
    let body: Record<string, string>;
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: "JSON inválido" }, { status: 400 });
    }

    const { name, date, description, photoUrl } = body;
    if (!name || !date || !description) {
      return Response.json(
        { error: "Campos requeridos: name, date, description" },
        { status: 400 },
      );
    }

    if (
      photoUrl && !COVER_URL.test(photoUrl) && !/^https:\/\/\S+$/.test(photoUrl)
    ) {
      return Response.json(
        { error: "La foto no tiene un formato válido." },
        { status: 400 },
      );
    }

    const result = await resultService.create({ name, date, description, photoUrl });
    const approved = await resultService.approve(result.id);
    return Response.json(approved, { status: 201 });
  },
};
