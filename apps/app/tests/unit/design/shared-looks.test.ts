// A look that several screens draw is written once (components/ui/shared.module.css) and taken with `composes`. The bundler follows
// one step only: a class taken from a class that itself takes its look from another file arrives without that look.
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cssRules, filesUnder, read } from "./guard";

type Taken = { by: string; name: string; from: string };

const taken: Taken[] = filesUnder("src", ".module.css").flatMap((file) => cssRules(read(file)).flatMap(({ selector, body }) =>
  [...body.matchAll(/composes:\s*([\w-]+)(?:\s+from\s+"([^"]+)")?/g)].map(([, name, from]) => (
    { by: `${file} ${selector}`, name, from: from ? path.posix.join(path.posix.dirname(file), from) : file }))));

describe("DESIGN looks shared between style files", () => {
  it("takes a class that exists", () => {
    const missing = taken.filter((x) => !cssRules(read(x.from)).some((r) => r.selector.split(/,\s*/).includes(`.${x.name}`)));
    expect(missing).toEqual([]);
  });

  it("takes the look where it is written, not through a class that takes it itself", () => {
    const lost = taken.flatMap((x) => taken.filter((y) => y.by === `${x.from} .${x.name}`)
      .filter((y) => !taken.some((z) => z.by === x.by && z.name === y.name && z.from === y.from)).map((y) => `${x.by} misses ${y.name} from ${y.from}`));
    expect(lost).toEqual([]);
  });

  // The two files load in either order (after a click through the app the shared one can come last), so a rule of the same weight may lose.
  it("changes a line it took only with a heavier selector", () => {
    const lines = (file: string, name: string) => cssRules(read(file)).filter((r) => r.selector.split(/,\s*/).includes(`.${name}`))
      .flatMap((r) => r.body.split(";").map((d) => d.split(":")[0].trim())).filter((p) => p && p !== "composes");
    const sides: Record<string, string> = { top: "inset-top", right: "inset-right", bottom: "inset-bottom", left: "inset-left" };
    const same = (a: string, b: string) => { const [x, y] = [sides[a] ?? a, sides[b] ?? b]; return x === y || x.startsWith(`${y}-`) || y.startsWith(`${x}-`); };
    const loose = taken.filter((x) => x.from !== x.by.split(" ")[0]).flatMap((x) => {
      const [file, name] = [x.by.split(" ")[0], x.by.split(" .")[1]];
      const look = lines(x.from, x.name);
      return lines(file, name).filter((own) => look.some((p) => same(own, p))).map((own) => `${x.by}: ${own}, also in ${x.name}`);
    });
    expect(loose).toEqual([]);
  });
});
