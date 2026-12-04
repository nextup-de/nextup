# Plan: dictation in every browser

> **Plan · 2026-12-05 · nothing built yet; D1 to D3 are Kevin's.** The raise composer's dictation (nextup#1102,
> `components/ideas/useDictation.ts`) runs on the browser's own speech recognition. This plan adds a second way that
> works in every browser: the page records the audio, the server sends it to the company's own AI provider for the
> text, and the text lands in the field like typed text. Step 0 is a fix that dictation needs either way.

## Why

Kevin, 5 Dec 2026: "die Sprechfunktion, die muss funktionieren." Two separate reasons it does not:

1. **The app forbids the microphone.** `next.config.ts` sends `Permissions-Policy: microphone=()` on every page
   since nextup#79 (28 Sep 2026). With that header Chrome, Edge and Safari refuse speech recognition and
   `getUserMedia` alike. With #1102 the person at least sees "The microphone is blocked". No browser can dictate until this
   changes.
2. **Not every browser has speech recognition.** Firefox has no Web Speech API. Brave (and, as reported, Arc) has
   the object, but its recogniser does not answer (error `network`): it is Google's server, which only Chrome may use. Safari
   recognises on Apple's servers, Chrome on Google's. Neither is a provider the company chose.

## Step 0: allow the microphone for the app itself (Kevin's file)

`next.config.ts`: `microphone=()` → `microphone=(self)`. Our own pages may ask for the microphone, frames and other
origins still may not, and the browser still asks the person once. Camera, geolocation and payment stay off. One line,
in #1102 or its own `fix:` PR. Without it nothing below can be tested in a real browser.

## How it works

```
browser                          app server (route handler)               company's provider
───────                          ─────────────────────────                ──────────────────
MediaRecorder, opus/webm  ──►    POST /api/[company]/dictation  ──►       /audio/transcriptions
(mp4 in Safari), ≤ 2 min         member? gate "dictate"? budget?          (Azure deployment, OpenAI-
level bars from the mic           audio in memory only, never stored      compatible model, or the
"Transcribing…" after Done  ◄──   { text }                         ◄──     stack's own STT service)
```

**Which way, per browser.** The browser's own recogniser first where it works (Chrome, Edge, Safari): live words,
no cost, nothing new leaves the app. The server way when there is no recogniser (Firefox), when it fails with
`network` (Brave, Arc), and always where the company says its people's voices may not go to Google or Apple (D1b).
The person sees one voice mode either way; only the words appear at the end instead of while speaking.

**The voice mode in record mode.** The same card as now (Paper A3): the level bars follow the real microphone level
(AnalyserNode), the clock runs, Discard and Done as now. After Done: "Transcribing…" in the card, then the text in
the field with the caret at the end. At 1:45 the clock turns to warning, at 2:00 it stops on its own and sends.
The language select stays and is sent along.

**Server.** A route handler, not a server action: audio is binary and larger than the 1 MB action body limit.

- `POST /api/[company]/dictation`, multipart: `audio`, `lang`. Signed-in member of the company only; at most 2 MB
  and 120 s; `server/throttle.ts`, about 20 per person per hour.
- The gate gets a purpose `dictate` (features/ai/gate.ts). It is on the raise path (grace to 120 %, Q7.4). It needs
  what every real call needs (AI on, signed agreement unless `local`) plus its own switch (D1).
- `server/ai/transcribe.ts`, the same shape as `openai.ts`:
  - `azure-openai`: `POST https://<endpoint>/openai/v1/audio/transcriptions`, header `api-key`, `model` = the
    transcription deployment.
  - `openai-compatible`: `<endpoint>/audio/transcriptions`, Bearer key, `model` = the transcription model.
  - `local`: `STT_URL` on the stack (D2).
  - `mock` and the demo stage: a fixed sentence, so the e2e can test the whole path without a provider.
  - `bedrock` and `anthropic`: none. Bedrock has no speech model and Anthropic's API takes no audio. These companies
    keep the browser way only (D3).
- Settings JSON gets `transcribeModel` (no column, like `brainModel`): an Azure deployment name or a model name. It is
  free text on purpose. Azure retires transcription models often: whisper in Azure is reported to end 15 Dec 2026,
  `gpt-4o-transcribe` in Data Zone EU on 26 Feb 2027 (Microsoft Q&A, not yet checked against Microsoft's retirement
  table). A model change must be a setting, not a release.
- Cost: `gpt-4o-transcribe` and `-mini` answer with `usage` in tokens, so the call is reserved, settled and priced like
  every other (`reserveAiCall` / `settleAiCall`, the company's own price per model, Q7.5). A model that answers
  without `usage` is counted by its duration as unpriced tokens against the token cap. About USD 0.006 per minute for
  `gpt-4o-transcribe`, about half for `-mini` (OpenAI list prices; Azure's EU price still to read).
- `/admin/assistant`: one field "Transcription model" and the switch (D1), next to the brain model. The usage table
  shows `dictate` as its own row.

**What never happens.** The audio is never written to disk, the database, a log or Sentry. It lives in memory for the
one request. The audit trail records "dictated, N seconds, model", never the audio. The text is the person's own words
in their own field, nothing more than typing. The provider keeps it as it keeps text today (Azure: abuse monitoring
up to 30 days unless the company's exemption is approved). Say so in the agreement annex (D1).

## The PRs

| # | What | Size | Needs |
|---|---|---|---|
| 0 | `microphone=(self)` | 1 line | Kevin (next.config.ts) |
| 1 | `server/ai/transcribe.ts`, purpose `dictate` in the gate, `transcribeModel` + switch in settings, the route with mock, unit tests | M | D1 |
| 2 | Record mode in `useDictation` (MediaRecorder, mime choice, level, 2-min cap, `network` → record), the card's "Transcribing…" state, e2e with Chromium's fake microphone and the mock | M | 1 |
| 3 | `/admin/assistant`: the field, the switch, the usage row; AI_PROVIDER.md and ASSISTANT.md | S | 1 |
| 4 | The stack's own STT service, OpenAI-compatible (`STT_URL`, `STT_API_KEY`), and `local` in transcribe.ts | M + hosting | D2 |

1 to 3 ship together behind the switch; 4 only when a customer runs `local` and asks.

## Decisions for Kevin

- **D1 Do people's voices go to the company's provider?** Recommendation: yes, behind a switch per company, off by
  default. Text already goes there; audio is a new kind of personal data, and a works council will ask about it.
  A company turns it on after its agreement names audio. Musterwerk: on after that check (Azure, Data Zone EU).
  - D1b, with it: a second switch "Never use the browser's recogniser" for companies that do not want Google or
    Apple to hear their people. Recommendation: build it in PR 2; it costs one line.
- **D2 A speech model on the stack** (e.g. faster-whisper behind an OpenAI-compatible server, its own container on the
  Hetzner box). Recommendation: not now. Only when a customer on `local` asks. It is a hosting change and needs a
  CPU budget measured first.
- **D3 Bedrock companies keep the browser way only.** AWS Transcribe would be a new outside host on the CLAUDE.md
  list. Recommendation: yes, browser only, until a Bedrock customer asks.

Taken by recommendation, no decision needed: route handler instead of action; 2-minute cap; no live words in record
mode; `dictate` on the raise path with grace; mock text in the demo stage.

## Tests

- Unit: the transcription URL and headers per provider; the gate for `dictate` (switch off, no agreement, budget used
  up, `bedrock`, `anthropic` outside the demo); mime choice; the 2-minute cap; `network` → record.
- e2e (Chromium, `--use-fake-device-for-media-stream`, demo company with the mock): Firefox-like (recogniser
  removed) → record → Done → "Transcribing…" → the mock sentence in the field; Discard leaves the field as it was.
- By hand: Firefox, Brave, Arc, Safari, Chrome on the stack with a real microphone, once Step 0 is live.

## Sources

- [Microsoft Q&A: gpt-4o-transcribe in the EU data zone](https://learn.microsoft.com/en-us/answers/questions/2259083/gpt-4o-transcribe-availability-within-eu-data-zone)
- [Microsoft Q&A: EU replacement for Azure Whisper before 15 Dec 2026](https://learn.microsoft.com/en-us/answers/questions/6070417/eu-resident-replacement-for-azure-openai-whisper-b)
- [Azure Foundry models: region availability](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure-region-availability)
- [OpenAI: gpt-4o-mini-transcribe](https://developers.openai.com/api/docs/models/gpt-4o-mini-transcribe.md)
