import type { Media } from "../types/Media.ts";
import { kv } from "../lib/kv.ts";

// Gallery records. Deliberately small: a club gallery is a few hundred
// entries, so listing the whole prefix and filtering in memory is enough.

const MAX_RETRIES = 3;

export function createMediaService(db: Deno.Kv) {
  const key = (id: string) => ["media", id] as const;

  async function get(id: string): Promise<Media | null> {
    return (await db.get<Media>(key(id))).value;
  }

  async function list(): Promise<Media[]> {
    const out: Media[] = [];
    for await (const entry of db.list<Media>({ prefix: ["media"] })) {
      if (entry.value) out.push(entry.value);
    }
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async function mutate(
    id: string,
    change: (current: Media) => Media,
  ): Promise<Media | null> {
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      const entry = await db.get<Media>(key(id));
      if (!entry.value) return null;
      const next = change(entry.value);
      const res = await db.atomic().check(entry).set(key(id), next).commit();
      if (res.ok) return next;
    }
    throw new Error("No se pudo actualizar el archivo");
  }

  return {
    get,
    /** Files that are in the bucket and approved: what the club sees. */
    async listApproved(): Promise<Media[]> {
      return (await list()).filter((m) => m.uploaded && m.approved);
    },
    /** Files waiting for an administrator. */
    async listPending(): Promise<Media[]> {
      return (await list()).filter((m) => m.uploaded && !m.approved);
    },
    async create(data: Media): Promise<Media> {
      await db.set(key(data.id), data);
      return data;
    },
    markUploaded(id: string, size: number): Promise<Media | null> {
      return mutate(id, (m) => ({ ...m, uploaded: true, size }));
    },
    approve(id: string): Promise<Media | null> {
      return mutate(id, (m) => ({ ...m, approved: true }));
    },
    async delete(id: string): Promise<boolean> {
      const entry = await db.get<Media>(key(id));
      if (!entry.value) return false;
      await db.delete(key(id));
      return true;
    },
  };
}

export const mediaService = createMediaService(await kv);
