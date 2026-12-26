// The input check every server action starts with (docs/ARCHITECTURE.md: validate (zod) -> session + role -> features).
// A server action is a public endpoint: anyone can call it with any arguments, not only the app's own screens. Each
// action names the shape it takes as a zod schema and refuses anything else with one answer, `badInput()`, before it
// reads the session or the database. The schemas only check the shape the screens already send (strings are strings,
// a form is a form, a text field is not a file); the rules on the values stay where they were, so valid input behaves
// exactly as before.
import { z } from "zod";
import { createT, type MessageKey } from "@/i18n";
import { getLocale } from "@/i18n/server";
import { fail, type ActionFail } from "@/lib/action-result";

/** The one refusal for input that does not have the shape the action takes. */
export const BAD_INPUT = "errors.badInput";
export type BadInput = ActionFail<typeof BAD_INPUT>;
export const badInput = (): BadInput => fail(BAD_INPUT);

/** A message of an action whose screen shows sentences as they are, in the language of the request. */
export async function say(key: MessageKey, params?: Record<string, string | number>): Promise<string> {
  return createT(await getLocale())(key, params);
}

/**
 * The same refusal as a sentence in the request's language, for actions whose other refusals are sentences the screen
 * shows as they are (overload, the privacy exports): there the key itself would reach the screen.
 */
export const badInputSentence = (): Promise<string> => say(BAD_INPUT);

/** The arguments as `schema` reads them, or null when they do not fit it. */
export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> | null {
  const parsed = schema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

/**
 * A `FormData` whose named fields are text or missing, never an uploaded file: what the app's own forms send. Fields
 * the action reads with `form.get` or `form.getAll` go in `names`; a file field is checked by the action itself.
 */
export const textForm = (...names: string[]) =>
  z.instanceof(FormData).refine((form) => names.every((name) => form.getAll(name).every((v) => typeof v === "string")));

/** A form action's arguments: the state React hands back (anything; the action ignores it) and a text-only form. */
export const formArgs = (...names: string[]) => z.tuple([z.unknown(), textForm(...names)]);
