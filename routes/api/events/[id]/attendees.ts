import { Handlers } from "$fresh/server.ts";
import { signupService } from "../../../../services/signupService.ts";
import { eventService } from "../../../../services/eventService.ts";
import { memberService } from "../../../../services/memberService.ts";
import { State } from "../../../../types/State.ts";

export const handler: Handlers<unknown, State> = {
  async GET(_req, ctx) {
    const event = await eventService.getById(ctx.params.id);
    if (!event || (!event.approved && !ctx.state.isAdmin)) {
      return Response.json({ error: "Evento no encontrado" }, { status: 404 });
    }

    const signups = await signupService.getByEventId(ctx.params.id);
    const ordered = signups.sort((a, b) =>
      new Date(a.signedUpAt).getTime() - new Date(b.signedUpAt).getTime()
    );

    // Emails and free-text comments belong to the athlete who wrote them; the
    // public roster is names and booking order only. Admins moderating the
    // event get the contact details.
    // Only link to profiles that exist and are visible to the club.
    const visible = new Map(
      (await memberService.getApproved()).map((m) => [m.id, !!m.avatar]),
    );
    const linked = (memberId?: string) =>
      memberId && visible.has(memberId) ? memberId : undefined;

    if (!ctx.state.isAdmin) {
      return Response.json(
        ordered.map((s) => ({
          memberId: linked(s.memberId),
          hasPhoto: !!s.memberId && visible.get(s.memberId) === true,
          memberName: s.memberName,
          signedUpAt: s.signedUpAt,
        })),
      );
    }

    return Response.json(
      ordered.map((s) => ({
        ...s,
        memberId: linked(s.memberId),
        hasPhoto: !!s.memberId && visible.get(s.memberId) === true,
      })),
    );
  },
};
