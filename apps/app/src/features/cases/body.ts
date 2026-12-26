// A case's text, split into what it says. Pure.

// A case body as the raise page writes it: the first paragraph says what it is, a "*Label* text" line is a
// fact (the start page's prompts, the demo script's main points), every other paragraph is context.
export function splitBody(body: string): { description: string; context: string | null; facts: { label: string; text: string }[] } {
  const facts: { label: string; text: string }[] = [], rest: string[] = [];
  for (const line of body.split("\n")) {
    const m = /^\*([^*]{1,40})\*\s*(.*)$/.exec(line.trim());
    if (!m) rest.push(line);
    else if (m[2].trim()) facts.push({ label: m[1].trim(), text: m[2].trim() });
  }
  const [description = "", ...more] = rest.join("\n").trim().split(/\n\s*\n/);
  return { description: description.trim(), context: more.join("\n\n").trim() || null, facts };
}
