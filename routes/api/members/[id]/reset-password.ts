import { Handlers } from "$fresh/server.ts";
import { hashPassword } from "../../../../lib/password.ts";
import { revokeAllMemberSessions } from "../../../../lib/session.ts";
import { memberService } from "../../../../services/memberService.ts";
import { State } from "../../../../types/State.ts";

const privateHeaders = { "Cache-Control": "no-store" };

// No 0/O, 1/l/I: the password is read out or typed from a message.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

function temporaryPassword(length = 12): string {
  // Rejection sampling keeps every character equally likely.
  const limit = 256 - (256 % ALPHABET.length);
  let out = "";
  while (out.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(length * 2));
    for (const b of bytes) {
      if (b < limit && out.length < length) out += ALPHABET[b % ALPHABET.length];
    }
  }
  return out;
}

export const handler: Handlers<unknown, State> = {
  // An administrator gives a member who forgot their password a temporary
  // one. Passwords are stored hashed, so the old one cannot be read back; it
  // is replaced, shown once here, and every open session of that member ends.
  async POST(_req, ctx) {
    if (!ctx.state.isAdmin) {
      return Response.json({ error: "Forbidden" }, {
        status: 403,
        headers: privateHeaders,
      });
    }
    const member = await memberService.getById(ctx.params.id);
    if (!member) {
      return Response.json({ error: "Miembro no encontrado" }, {
        status: 404,
        headers: privateHeaders,
      });
    }

    const password = temporaryPassword();
    const record = await hashPassword(password);
    const updated = await memberService.update(member.id, {
      passwordHash: record.hash,
      passwordSalt: record.salt,
    });
    if (!updated) {
      return Response.json({ error: "La cuenta ya no está activa" }, {
        status: 409,
        headers: privateHeaders,
      });
    }
    await revokeAllMemberSessions(member.id);

    return Response.json(
      { name: member.name, temporaryPassword: password },
      { headers: privateHeaders },
    );
  },
};
