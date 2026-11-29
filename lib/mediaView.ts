import { presignUrl } from "./b2.ts";
import type { Media } from "../types/Media.ts";

/** What the browser is allowed to know about a file. */
export async function toView(m: Media, viewerId: string | null) {
  return {
    id: m.id,
    kind: m.kind,
    caption: m.caption,
    target: m.target ?? null,
    uploaderName: m.uploaderName,
    createdAt: m.createdAt,
    approved: m.approved,
    mine: viewerId !== null && m.uploaderId === viewerId,
    // Short-lived inline link used for the thumbnail or player.
    url: await presignUrl("GET", m.key, { expiresIn: 3600 }),
  };
}
