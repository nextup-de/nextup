// The console's AI form: what it holds, read into the settings that are stored, or the detail of the first thing wrong. Pure.
import { AI_PROVIDER_CHOICES, type AiProviderChoice } from "@nextup/contracts/public";
import { cleanBrainModel } from "@/features/admin/connector-views";
import { type ModelPrices, parsePriceLines } from "@/features/ai/prices";
import { type AiSettings, DEFAULT_REGION } from "@/features/ai/settings";
import { normalizeSiteUrl } from "@/features/integrations/jira/settings";
import { asObjectLike, trimmedUpTo } from "@/lib/utils/guards";

type Read<T> = { ok: true; value: T } | { ok: false; detail: string };
type Fields = Record<string, unknown>;
/** `key`: the typed API key, "" when none was typed (the saved one stays). */
export type AiForm = { choice: AiProviderChoice; settings: AiSettings; key: string };

const wrong = (detail: string): { ok: false; detail: string } => ({ ok: false, detail });
const isChoice = (v: unknown): v is AiProviderChoice => (AI_PROVIDER_CHOICES as readonly unknown[]).includes(v);

export function readAiForm(raw: unknown): Read<AiForm> {
  const r = asObjectLike(raw);
  if (!isChoice(r.choice)) return wrong("choice");
  const choice = r.choice;
  const endpoint = endpointOf(r, choice);
  if (!endpoint.ok) return endpoint;
  const prices = pricesOf(r);
  if (!prices.ok) return prices;
  const own = prices.value ? { prices: prices.value } : {};
  // The model on this stack takes no endpoint, model, deployment or key: whatever the form still holds from
  // another choice is dropped, so nothing saved could point outside the stack. The prices still apply.
  if (choice === "local") {
    const settings: AiSettings = { choice, region: DEFAULT_REGION, model: "", endpoint: null, deployment: null, brainModel: null, ...own };
    return { ok: true, value: { choice, settings, key: "" } };
  }
  const settings: AiSettings = {
    choice,
    region: trimmedUpTo(r.region, 40) || DEFAULT_REGION,
    model: trimmedUpTo(r.model, 120),
    endpoint: endpoint.value,
    deployment: hasFixedAddress(choice) ? null : trimmedUpTo(r.deployment, 120) || null,
    brainModel: cleanBrainModel(r.brainModel),
    ...own,
  };
  return { ok: true, value: { choice, settings, key: trimmedUpTo(r.key, 500) } };
}

/** The model on this stack, and the Claude API with Anthropic's own address: an endpoint or deployment the form still holds is dropped. */
const hasFixedAddress = (choice: AiProviderChoice) => choice === "local" || choice === "anthropic";

function endpointOf(r: Fields, choice: AiProviderChoice): Read<string | null> {
  const typed = hasFixedAddress(choice) ? "" : trimmedUpTo(r.endpoint, 300);
  const endpoint = typed ? normalizeSiteUrl(typed) : null;
  const needed = choice === "azure-openai" || choice === "openai-compatible";
  return !endpoint && (typed || needed) ? wrong("endpoint") : { ok: true, value: endpoint };
}

/** The company's own prices, one model per line (features/ai/prices.ts); a line that does not read is refused by number. */
function pricesOf(r: Fields): Read<ModelPrices | undefined> {
  const text = typeof r.prices === "string" ? r.prices : "";
  if (text.length > 5000) return wrong("prices");
  const read = parsePriceLines(text);
  if (!read.ok) return wrong(`prices, line ${read.line}`);
  return { ok: true, value: Object.keys(read.prices).length ? read.prices : undefined };
}
