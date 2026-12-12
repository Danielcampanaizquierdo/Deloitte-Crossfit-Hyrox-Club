import { Handlers } from "$fresh/server.ts";
import { memberService } from "../../../../services/memberService.ts";
import { prService } from "../../../../services/prService.ts";
import { State } from "../../../../types/State.ts";

/** Public club profile of one member: what the rest of the club may know
 * (no email, no credentials) plus their approved PRs. Only logged-in members
 * reach it (see _middleware.ts). */
export const handler: Handlers<unknown, State> = {
  async GET(_req, ctx) {
    const member = await memberService.getById(ctx.params.id);
    if (
      !member || member.active === false || member.deletedAt ||
      (!member.approved && !ctx.state.isAdmin)
    ) {
      return Response.json({ error: "Perfil no encontrado" }, { status: 404 });
    }
    const prs = (await prService.getApproved())
      .filter((p) => p.memberId === member.id)
      .sort((a, b) =>
        new Date(b.date).getTime() - new Date(a.date).getTime()
      )
      .map((p) => ({
        movement: p.movement,
        weight: p.weight,
        metric: p.metric,
        date: p.date instanceof Date ? p.date.toISOString() : String(p.date),
      }));

    return Response.json({
      id: member.id,
      name: member.name,
      level: member.level,
      goal: member.goal,
      location: member.location,
      office: member.office,
      department: member.department,
      bio: member.bio,
      hasPhoto: !!member.avatar,
      joinedAt: member.joinedAt instanceof Date
        ? member.joinedAt.toISOString()
        : String(member.joinedAt),
      prs,
    }, { headers: { "Cache-Control": "private, max-age=30" } });
  },
};
