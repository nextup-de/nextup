/** The server-sent events of a response body, one call per complete event. */
export async function readEvents(body: NonNullable<Response["body"]>, on: (event: string, data: Record<string, unknown>) => void) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let cut: number;
    while ((cut = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, cut);
      buf = buf.slice(cut + 2);
      const event = block.match(/^event: (.+)$/m)?.[1];
      const raw = block.match(/^data: (.+)$/m)?.[1];
      if (!event || !raw) continue;
      on(event, JSON.parse(raw) as Record<string, unknown>);
    }
  }
}
