// The raise page with the model's reading (docs/IDEAS.md): the demo suite has no brain, so the idea turn
// answers from here, in the route's own events. With a reading the page shows it and says it is the AI's; with
// none, or when a reading stops coming, it says the rules checked it; a slow answer shows it is on its way, and
// a message cut off by a reload comes back. What the reading itself says is services/brain's test.
import type { Page, Route } from "@playwright/test";
import { aiMessages, ANSWER, expect, settled, showSidebar, START, test } from "../helpers";

type Dials = { value: number; feasibility: number; cost: number; fit: number; risk: number };
const reading = (d: Dials, open: string[]) => ({
  dials: (Object.keys(d) as (keyof Dials)[]).map((key) => ({ key, score: d[key], note: `The ${key} note from the model.`, basis: `What would move ${key}.` })),
  overall: 50, summary: "The summary from the model.", advice: "pilot", advice_why: "The advice from the model.",
  pattern: "The pattern from the model.", route_id: null, route_reason: "", same_as: null, related: null, open,
  model: "test", version: "t1", similar: [{ id: "x1", title: "An earlier item from the model", status: "open", same: false }], checked: 7,
});
const PARTS = ["fit", "impact", "feasibility", "clarity"].map((id) => ({ id, label: id, value: 40, found: [], missing: ["Which company goal does it serve?"] }));
const sse = (reply: string, r: ReturnType<typeof reading> | null) => [
  ["scores", { overall: r?.overall ?? 40, parts: PARTS, sameAs: null, threshold: 70, delta: null, replies: [], reading: r }],
  ["text", { text: reply }],
  ["done", { text: reply, overall: r?.overall ?? 40 }],
].map(([event, data]) => `event: ${String(event)}\ndata: ${JSON.stringify(data)}\n\n`).join("");

/** The next answers of the idea turn, in order; `wait` holds one back that long. */
function answers(page: Page, list: { reply: string; read: ReturnType<typeof reading> | null; wait?: number }[]) {
  return page.route("**/ideas/turn", async (route: Route) => {
    const next = list.shift();
    if (!next) return route.abort();
    if (next.wait) await new Promise((r) => setTimeout(r, next.wait));
    await route.fulfill({ status: 200, contentType: "text/event-stream", body: sse(next.reply, next.read) }).catch(() => undefined); // the page may be gone
  });
}
const Q1 = "How many minutes does it save?", Q2 = "Who decides this on line 3?";
const LOW: Dials = { value: 20, feasibility: 25, cost: 45, fit: 30, risk: 40 }, HIGH: Dials = { ...LOW, value: 65, fit: 70 };
// The five dials pinned on top of the chat, and the one question a reply asks (its words fold inside it).
const scores = (page: Page) => page.getByRole("group", { name: "Scores" });
const question = (page: Page) => page.getByRole("group", { name: "Still unclear" });
/** The analysis sheet, from the sidebar's Analysis button. */
async function openAnalysis(page: Page) {
  await showSidebar(page);
  await page.getByRole("button", { name: "Analysis", exact: true }).click();
  await expect(page.getByRole("button", { name: "Close analysis" })).toBeVisible();
}

async function raise(page: Page, text = "Book the test rig by slot") {
  await page.goto("/acme/raise");
  await page.getByRole("textbox", { name: START }).fill(text);
  await page.getByRole("button", { name: "Ask NextUp" }).click();
}
async function say(page: Page, text: string) {
  await settled(page);
  // A ready idea's dock is Publish with Keep editing (Raise.tsx): Keep editing brings the field back.
  const keep = page.getByRole("button", { name: "Keep editing", exact: true });
  if (await keep.isVisible()) await keep.click();
  const box = page.getByRole("textbox", { name: ANSWER });
  await box.fill(text);
  await box.press("Enter");
}

test("with a reading: the dials on top, one question that opens to the reply, then what the answer moved", async ({ page }) => {
  await answers(page, [{ reply: "First reply.", read: reading(LOW, [Q1, Q2]) }, { reply: "Second reply.", read: reading(HIGH, [Q2]) }]);
  await raise(page);

  await expect(aiMessages(page).first()).toContainText("First reply.");
  await expect(scores(page).getByRole("button", { name: /^Show reasoning for/ })).toHaveCount(5);
  await expect(scores(page)).not.toContainText("Checked by rules");
  await expect(page.getByText("What the AI found")).toHaveCount(0); // the chat holds no analysis of its own (DESIGN_RULES §9)
  await expect(question(page).getByText(Q1)).toHaveCount(1);
  await expect(page.getByText("First reply.")).toBeHidden(); // the coach's words wait inside the question
  await question(page).getByText(Q1).click();
  await expect(page.getByText("First reply.")).toBeVisible();

  await say(page, "About 20 minutes per changeover on every shift.");
  await expect(aiMessages(page).last()).toContainText("Second reply.");
  const read = page.getByRole("group", { name: "AI analysis" });
  await expect(read).toContainText("Value");
  await expect(read).toContainText("Fit");
  await expect(read).not.toContainText("Low cost"); // it did not move
  await expect(scores(page)).toContainText("65"); // the dials stand as the idea reads now
  // What it asked before stays: reworded or answered, the page cannot tell, so no tick.
  const asked = page.getByRole("group", { name: "Asked" });
  await expect(asked).toContainText(Q1);
  await expect(asked.getByLabel("Answered")).toHaveCount(0);

  // A dial opens to its one point and leads to the full analysis.
  await scores(page).getByRole("button", { name: "Show reasoning for Value" }).click();
  await expect(scores(page)).toContainText("The value note from the model.");
  await scores(page).getByRole("button", { name: "Full analysis" }).click();
  for (const text of ["What the AI found", "The summary from the model.", "The advice from the model.", "The pattern from the model.", "An earlier item from the model"]) {
    await expect(page.getByText(text)).toBeVisible();
  }
  await expect(page.getByText("AI suggestions only. You make the decision.")).toBeVisible();
});

test("no reading: the page says the rules checked it and claims no AI", async ({ page }) => {
  await answers(page, [{ reply: "First reply.", read: null }, { reply: "Second reply.", read: null }]);
  await raise(page);

  await expect(scores(page)).toContainText("Checked by rules - no AI answered");
  await say(page, "About 20 minutes per changeover on every shift.");
  await expect(aiMessages(page).last()).toContainText("Second reply.");
  await expect(scores(page)).toContainText("Checked by rules - no AI answered");
  await expect(page.getByRole("group", { name: "AI analysis" })).toHaveCount(0);
  await openAnalysis(page);
  await expect(page.getByText("Checked by rules - no AI answered")).toBeVisible();
  await expect(page.getByText("What the AI found")).toHaveCount(0);
  await expect(page.getByText("AI suggestions only. You make the decision.")).toHaveCount(0);
});

test("reading, none, reading: the dials say who read them last and compare across the gap", async ({ page }) => {
  await answers(page, [
    { reply: "First reply.", read: reading(LOW, [Q1, Q2]) },
    { reply: "Rules reply.", read: null },
    { reply: "Third reply.", read: reading(HIGH, [Q2]) },
  ]);
  await raise(page);
  await expect(aiMessages(page).first()).toContainText("First reply.");
  await expect(scores(page)).not.toContainText("Checked by rules");

  await say(page, "An answer the rules read.");
  await expect(aiMessages(page).last()).toContainText("Rules reply.");
  await expect(scores(page)).toContainText("Checked by rules - no AI answered");

  await say(page, "An answer the model reads again.");
  await expect(aiMessages(page).last()).toContainText("Third reply.");
  await expect(scores(page)).not.toContainText("Checked by rules");
  await expect(page.getByRole("group", { name: "AI analysis" })).toContainText("Value"); // moved since the last reading
});

test("none, then the first reading: nothing to compare, and the page does not say nothing moved", async ({ page }) => {
  await answers(page, [{ reply: "First reply.", read: null }, { reply: "Second reply.", read: reading(HIGH, [Q2]) }]);
  await raise(page);
  await expect(scores(page)).toContainText("Checked by rules");
  await say(page, "An answer the model reads.");
  await expect(aiMessages(page).last()).toContainText("Second reply.");
  await expect(scores(page)).not.toContainText("Checked by rules");
  await expect(page.getByRole("group", { name: "AI analysis" })).toHaveCount(0); // no chips, and no line saying so
});

test("a slow answer shows it is on its way, and nothing can be sent meanwhile", async ({ page }) => {
  await answers(page, [{ reply: "First reply.", read: reading(LOW, [Q1]) }, { reply: "Second reply.", read: reading(HIGH, []), wait: 6_000 }]);
  await raise(page);
  await expect(aiMessages(page).first()).toContainText("First reply.");

  await say(page, "About 20 minutes per changeover.");
  await expect(page.getByLabel("NextUp is typing")).toContainText("Reading your answer.");
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeDisabled();
  await expect(aiMessages(page).last()).toContainText("Second reply.", { timeout: 20_000 });
  await expect(page.getByLabel("NextUp is typing")).toHaveCount(0);
});

test("the wait says which step the brain is on", async ({ page }) => {
  // A real stream, held open between events: route.fulfill can only hand over a whole body.
  const event = (name: string, data: unknown) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
  const later = reading(HIGH, []);
  await page.addInitScript(({ first, reading, coaching, rest }) => {
    const real = window.fetch;
    let n = 0;
    window.fetch = async (input, init) => {
      if (!String(input instanceof Request ? input.url : input).includes("/ideas/turn")) return real(input, init);
      if (n++ === 0) return new Response(first, { headers: { "Content-Type": "text/event-stream" } });
      const bytes = new TextEncoder();
      return new Response(new ReadableStream({
        start(c) {
          c.enqueue(bytes.encode(reading));
          setTimeout(() => c.enqueue(bytes.encode(coaching)), 1_500);
          setTimeout(() => { c.enqueue(bytes.encode(rest)); c.close(); }, 4_000);
        },
      }), { headers: { "Content-Type": "text/event-stream" } });
    };
  }, {
    first: sse("First reply.", reading(LOW, [Q1])),
    reading: event("status", { step: "reading" }),
    coaching: event("scores", { overall: later.overall, parts: PARTS, sameAs: null, threshold: 70, delta: null, replies: [], reading: later }) + event("status", { step: "coaching" }),
    rest: event("text", { text: "Second reply." }) + event("done", { text: "Second reply.", overall: later.overall }),
  });
  await raise(page);
  await expect(aiMessages(page).first()).toContainText("First reply.");

  await say(page, "About 20 minutes per changeover.");
  await expect(page.getByLabel("NextUp is typing")).toContainText("Reading your answer.");
  await expect(page.getByLabel("NextUp is typing")).toContainText("Writing the reply.");
  await expect(aiMessages(page).last()).toContainText("Second reply.", { timeout: 20_000 });
});

test("leaving during the wait and coming back finds the message still on its way", async ({ page }) => {
  await answers(page, [{ reply: "First reply.", read: reading(LOW, [Q1]) }, { reply: "Second reply.", read: reading(HIGH, []), wait: 6_000 }]);
  await raise(page);
  await expect(aiMessages(page).first()).toContainText("First reply.");

  await say(page, "Sent, then off to the feed.");
  await page.getByRole("link", { name: "Explore" }).click();
  await expect(page).toHaveURL(/\/acme\/feed/);
  await page.getByRole("link", { name: "Raise" }).click();
  await expect(page).toHaveURL(/\/acme\/raise/);
  await expect(page.getByText("Sent, then off to the feed.")).toBeVisible();
  await expect(page.getByLabel("NextUp is typing")).toBeVisible();
  await expect(aiMessages(page).last()).toContainText("Second reply.", { timeout: 20_000 });
});

test("a reload during the wait puts the message back in the box", async ({ page }) => {
  await answers(page, [{ reply: "First reply.", read: reading(LOW, [Q1]) }, { reply: "Never seen.", read: null, wait: 20_000 }]);
  await raise(page);
  await expect(aiMessages(page).first()).toContainText("First reply.");

  await say(page, "Sent, then the page reloads.");
  await expect(page.getByLabel("NextUp is typing")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("textbox", { name: ANSWER })).toHaveValue("Sent, then the page reloads.");
});

test("a reload during the first wait: the idea is back on the start page and leaves no empty draft", async ({ page }) => {
  await answers(page, [{ reply: "Never seen.", read: null, wait: 20_000 }]);
  await raise(page, "An idea cut off by a reload");
  await expect(page.getByRole("region", { name: "Evaluating" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("textbox", { name: START })).toHaveValue("An idea cut off by a reload");
  await expect(page.getByText("Untitled idea")).toHaveCount(0);
});

test("the reading stays after a reload, from what was kept with the turn", async ({ page }) => {
  await answers(page, [{ reply: "First reply.", read: reading(LOW, [Q1]) }, { reply: "Second reply.", read: reading(HIGH, [Q2]) }]);
  await raise(page);
  await expect(aiMessages(page).first()).toContainText("First reply.");
  await say(page, "About 20 minutes per changeover.");
  await expect(aiMessages(page).last()).toContainText("Second reply.");

  await page.reload();
  await expect(aiMessages(page).last()).toContainText("Second reply.");
  await expect(scores(page).getByRole("button", { name: /^Show reasoning for/ })).toHaveCount(5);
  await expect(page.getByRole("group", { name: "AI analysis" })).toContainText("Value");
  await expect(question(page)).toContainText(Q2);
});

test.describe("in German", () => {
  test.use({ locale: "de-DE" });
  test.beforeEach(async ({ context }) => {
    await context.addCookies([{ name: "nextup_locale", value: "de", domain: "localhost", path: "/" }]);
  });

  test("the page's own words are German with a reading and without", async ({ page }) => {
    await answers(page, [{ reply: "Erste Antwort.", read: reading(LOW, [Q1]) }, { reply: "Regeln.", read: null }]);
    await page.goto("/acme/raise");
    await page.getByRole("textbox", { name: /Beschreiben Sie, was Sie stört/ }).fill("Prüfstand nach Slots buchen");
    await page.getByRole("button", { name: "NextUp fragen" }).click();
    await expect(page.getByRole("group", { name: "Bewertung" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Bewertung" })).not.toContainText("Nach Regeln geprüft");

    const box = page.getByRole("textbox", { name: /Antworten Sie oder ergänzen Sie/ });
    await box.fill("Etwa 20 Minuten pro Umrüstung.");
    await box.press("Enter");
    await expect(page.getByRole("group", { name: "Bewertung" })).toContainText("Nach Regeln geprüft - keine KI hat geantwortet");
  });
});
