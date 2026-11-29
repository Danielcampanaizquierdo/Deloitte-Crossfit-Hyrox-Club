import { kv } from "./kv.ts";
import { revokeAllMemberSessions } from "./session.ts";
import {
  memberApprovalKey,
  memberEmailKey,
  memberKey,
  normalizeEmail,
} from "../repositories/keys.ts";
import { prService } from "../services/prService.ts";
import type { Member } from "../types/Member.ts";

export interface PurgeResult {
  name: string;
  email: string;
  removedPrs: number;
}

/** Permanently removes a member: the account, its email reservation, its
 * approval index entries, its open sessions and every PR it recorded. Event
 * bookings and WOD scores are left alone; they only carry the name typed at
 * the time. Works on accounts that were already soft-deleted too.
 * Returns null when there is no such member, or "conflict" when the account
 * changed while it was being removed. */
export async function purgeMemberById(
  id: string,
): Promise<PurgeResult | null | "conflict"> {
  const db = await kv;
  const entry = await db.get<Member>(memberKey(id));
  const member = entry.value;
  if (!member) return null;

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
  if (!res.ok) return "conflict";

  await revokeAllMemberSessions(id);
  return { name: member.name, email: member.email, removedPrs };
}

/** Same, looked up by email. This reaches accounts that no longer show up in
 * any list (soft-deleted, or never approved) but still hold the email. */
export async function purgeMemberByEmail(
  email: string,
): Promise<PurgeResult | null | "conflict"> {
  const db = await kv;
  const normalized = normalizeEmail(email);
  const index = await db.get<string>(memberEmailKey(normalized));
  if (index.value === null) return null;

  const result = await purgeMemberById(index.value);
  if (result === null) {
    // The reservation outlived its account: just release the email.
    await db.delete(memberEmailKey(normalized));
    return { name: "(cuenta sin perfil)", email: normalized, removedPrs: 0 };
  }
  return result;
}
