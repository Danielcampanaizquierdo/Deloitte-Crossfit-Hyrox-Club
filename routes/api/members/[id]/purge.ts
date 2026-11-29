import { Handlers } from "$fresh/server.ts";
import { kv } from "../../../../lib/kv.ts";
import { revokeAllMemberSessions } from "../../../../lib/session.ts";
import {
  memberApprovalKey,
  memberEmailKey,
  memberKey,
} from "../../../../repositories/keys.ts";
import { prService } from "../../../../services/prService.ts";
import type { Member } from "../../../../types/Member.ts";
import { State } from "../../../../types/State.ts";

const privateHeaders = { "Cache-Control": "no-store" };

export const handler: Handlers<unknown, State> = {
  // Permanent removal, for an administrator only. Unlike the normal delete,
  // which keeps the email reserved so history cannot be reassigned, this frees
  // the email and removes the member's personal records.
  //
  // Removed: the account, its email reservation and approval index entries,
  // its open sessions and every PR it recorded. Event bookings and WOD scores
  // are left untouched; they only carry the name that was typed at the time.
  async POST(_req, ctx) {
    if (!ctx.state.isAdmin) {
      return Response.json({ error: "Forbidden" }, {
        status: 403,
        headers: privateHeaders,
      });
    }

    const id = ctx.params.id;
    const db = await kv;
    const entry = await db.get<Member>(memberKey(id));
    const member = entry.value;
    if (!member) {
      return Response.json({ error: "Miembro no encontrado" }, {
        status: 404,
        headers: privateHeaders,
      });
    }

    // PRs first: if this fails half way, the account still exists and the
    // purge can simply be run again.
    const prs = (await prService.getAll()).filter((p) => p.memberId === id);
    let removedPrs = 0;
    for (const pr of prs) {
      if (await prService.delete(pr.id)) removedPrs++;
    }

    const res = await db.atomic()
      .check(entry)
      .delete(memberKey(id))
      .delete(memberEmailKey(member.email))
      .delete(memberApprovalKey(true, id))
      .delete(memberApprovalKey(false, id))
      .commit();
    if (!res.ok) {
      return Response.json(
        { error: "La cuenta cambió mientras se borraba. Inténtalo de nuevo." },
        { status: 409, headers: privateHeaders },
      );
    }

    await revokeAllMemberSessions(id);
    return Response.json(
      { success: true, name: member.name, removedPrs },
      { headers: privateHeaders },
    );
  },
};
