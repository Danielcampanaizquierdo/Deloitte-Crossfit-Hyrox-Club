/** Cover photos for events and results, kept as binary JPEG in Deno KV.
 *
 * A KV value is capped at 64 KiB, so a photo is split into 60 KB chunks and
 * written in one atomic commit. Up to 6 chunks (360 KB) lets covers keep
 * ~1600 px of detail, several times what an inline data URI allowed. They are
 * served as real images (see routes/api/covers/[id].ts) so the browser caches
 * them instead of every page carrying them inline. */

export const COVER_CHUNK = 60_000;
export const COVER_MAX_BYTES = COVER_CHUNK * 6;
export const COVER_URL = /^\/api\/covers\/[0-9a-f-]{36}$/;

const key = (id: string, n: number) => ["covers", id, n] as const;

export function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8 &&
    bytes[2] === 0xff;
}

export async function saveCover(
  kv: Deno.Kv,
  bytes: Uint8Array,
): Promise<string> {
  const id = crypto.randomUUID();
  const op = kv.atomic();
  const chunks = Math.ceil(bytes.length / COVER_CHUNK);
  for (let n = 0; n < chunks; n++) {
    op.set(key(id, n), bytes.slice(n * COVER_CHUNK, (n + 1) * COVER_CHUNK));
  }
  op.set(["covers_meta", id], { chunks, size: bytes.length });
  const res = await op.commit();
  if (!res.ok) throw new Error("No se pudo guardar la foto");
  return id;
}

export async function loadCover(
  kv: Deno.Kv,
  id: string,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const meta = await kv.get<{ chunks: number; size: number }>([
    "covers_meta",
    id,
  ]);
  if (!meta.value) return null;
  const parts = await kv.getMany<Uint8Array[]>(
    Array.from({ length: meta.value.chunks }, (_, n) => key(id, n)),
  );
  const out = new Uint8Array(meta.value.size);
  let offset = 0;
  for (const p of parts) {
    if (!p.value) return null;
    out.set(p.value, offset);
    offset += p.value.length;
  }
  return out;
}
