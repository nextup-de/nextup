import { expect, it } from "vitest";
import { readEvents } from "@/components/ideas/readEvents";

it("readEvents: one call per complete event, whatever the chunks cut through; an unfinished one is dropped", async () => {
  const chunks = ["event: text\nda", 'ta: {"text":"a"}\n', '\n: keep-alive\n\nevent: done\ndata: {"ok":true}\n\nevent: text\ndata: {"text":"never'];
  const body = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(c) {
      for (const x of chunks) c.enqueue(new TextEncoder().encode(x));
      c.close();
    },
  });
  const seen: [string, unknown][] = [];
  await readEvents(body, (event, data) => seen.push([event, data]));
  expect(seen).toEqual([["text", { text: "a" }], ["done", { ok: true }]]);
});
