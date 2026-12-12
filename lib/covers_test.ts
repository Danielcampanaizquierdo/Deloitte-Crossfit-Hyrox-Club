import { assertEquals } from "std/assert/mod.ts";
import { COVER_URL, isJpeg, loadCover, saveCover } from "./covers.ts";

Deno.test("a cover larger than one KV value round-trips through chunks", async () => {
  const kv = await Deno.openKv(":memory:");
  try {
    const bytes = new Uint8Array(200_000).map((_, i) => i % 251);
    bytes.set([0xff, 0xd8, 0xff, 0xe0]);
    const id = await saveCover(kv, bytes);
    assertEquals(COVER_URL.test(`/api/covers/${id}`), true);
    assertEquals(await loadCover(kv, id), bytes);
    assertEquals(await loadCover(kv, crypto.randomUUID()), null);
  } finally {
    kv.close();
  }
});

Deno.test("only JPEG bytes are accepted as covers", () => {
  assertEquals(isJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0])), true);
  assertEquals(isJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0])), false);
});
