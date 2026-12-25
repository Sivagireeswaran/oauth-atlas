# OAuth Atlas

A developer should know whether an integration means an afternoon of setup or an external review before promising a launch. OAuth Atlas turns provider requirements into a shareable plan: **effort, approval gates, a checklist, blockers, and human handoffs**.

Built for the Composio APM Integrations take-home. Four curated examples demonstrate different paths; a live research agent accepts an unfamiliar app name or website. The UI does not simulate live generation when credentials are absent.

## Run locally

Requires **Node.js 22+**.

```sh
npm install
cp .env.example .env
# Set GEMINI_API_KEY in .env to enable the free-tier research option.
npm run dev
```

On Windows PowerShell, use `npm.cmd` and `Copy-Item .env.example .env`. Do not overwrite an existing configured `.env`.

Open **http://localhost:3000**. The curated library works without an API key. After changing environment variables, restart the server and refresh the browser.

**Free-tier setup:** create a Gemini API key in [Google AI Studio](https://aistudio.google.com/api-keys), keep the project on the Free tier, and set `RESEARCH_PROVIDER=gemini` and `GEMINI_API_KEY` in `.env`. The default model is `gemini-2.5-flash-lite`. Google's [pricing page](https://aistudio.google.com/docs/pricing#gemini-2.5-flash-lite) currently lists free text generation and Search grounding for this model; actual quotas and eligibility depend on your project and can change. Each guide uses two model calls. Exhausted quotas produce an error, never an automatic switch to a paid provider. Free-tier content may be used to improve Google's products: only supply public app requirements.

OpenAI remains optional: set `RESEARCH_PROVIDER=openai` and supply a funded `OPENAI_API_KEY`. A ChatGPT subscription does not supply API credits. The app cannot determine whether a Google project has paid billing enabled, so verify the tier in AI Studio if you want zero billing.

```sh
npm run build
npm start
```

Both commands use one Node server: Express serves the API and Vite development middleware or the built React app. Secrets stay on the server.

| Variable                 | Purpose                                                                          |
| ------------------------ | -------------------------------------------------------------------------------- |
| `RESEARCH_PROVIDER`      | `gemini` in the example configuration, or `openai`. No cross-provider fallback.  |
| `GEMINI_API_KEY`         | Google AI Studio key; required for Gemini. Never use a `VITE_` prefix.           |
| `GEMINI_MODEL`           | Defaults to `gemini-2.5-flash-lite`; must support Google Search and JSON output. |
| `OPENAI_API_KEY`         | Enables OpenAI Responses API research. Never use a `VITE_` prefix.               |
| `OPENAI_MODEL`           | Defaults to `gpt-4.1`; must support Responses web search and structured outputs. |
| `PORT`                   | Defaults to `3000`.                                                              |
| `DATA_DIR`               | Generated guide JSON files; defaults to `./data`.                                |
| `GENERATION_ACCESS_CODE` | Optional demo password required to spend API credits. Guides remain public.      |
| `TRUST_PROXY_HOPS`       | Optional exact trusted reverse-proxy hop count. Leave unset locally.             |

## Try the experience

1. **Gmail**: compare setup effort with restricted-scope review; inspect claim citations and the assessment blocker.
2. **Slack**: distinguish a workspace pilot from commercial distribution. Open “Blockers & handoffs.”
3. **GitHub**: check a task, reload, and export the guide. Organization approval is separate from registration.
4. **Notion**: inspect installation audience and optional Marketplace listing.
5. With the API key configured, select **Research an app**, enter `https://linear.app`, choose Public SaaS, and describe a task such as “read and create customer issues.” This provider is not in the seed library. Watch real job progress, inspect the resulting evidence, and open its copied URL in a second browser.
6. Try an ambiguous or unsupported provider. A useful outcome can be **unconfirmed OAuth support**, with investigation steps instead of invented registration instructions.

Checklist progress is private to the browser. Sharing a guide shares its content, not your progress. A localhost link only works on the same machine; public sharing needs a deployed server.

## Product decisions

- **Start with app ownership.** A provider OAuth app is the identity users authorize; a connection is an individual consent grant and credentials. Composio-managed auth can avoid owning the provider registration. Custom apps matter for consent branding, scopes, and quota. See [Composio’s ownership guide](https://docs.composio.dev/docs/authentication/custom-app-vs-managed-app).
- **Scope the problem by intended use.** Audience and feature affect requirements. Library examples explicitly state their scenario; live research accepts a different one. We do not silently relabel one guide for every audience.
- **Four different paths, not 100 shallow summaries.** GitHub: registration and organization controls. Slack: distribution policy. Gmail: scope-dependent verification. Notion: installation scope and optional listing.
- **Separate evidence from confidence.** Claims are documented, estimated, or unverified. Curated source review, AI research, and authenticated setup are distinct. The UI never turns a checked box into provider approval.
- **Make the handoff concrete.** Each step names its actor, links to an official page where available, and identifies what blocks the next step. Markdown exports carry the same evidence and limitations as the UI.

## Research architecture

```text
React form → POST /api/research → bounded background job
  → Gemini + Google Search, or OpenAI Responses + web_search
  → structured-output synthesis using the research notes
  → Zod + citation-reference + URL-provenance validation
  → atomic JSON save → stable /guides/:id URL + Markdown export
```

This is one agent workflow with two model calls, not a claim of multiple independent researchers. A separate synthesis pass keeps the structured guide constrained to the collected research. OpenAI tool sources/citation annotations or Gemini grounding chunks supply the URL allowlist; URLs from model prose do not. The synthesis cannot invent citation IDs or source/action URLs absent from that allowlist. This checks provenance, **not entailment or factual accuracy**. Prefer official sources is a prompt policy, not a guaranteed domain classifier. Google search suggestions, when returned, are preserved and shown in a sandboxed iframe without script or same-origin permissions. Grounded links may be Google redirect URLs; these are preserved rather than replaced with guessed direct URLs.

The agent researches and prepares a plan. It cannot authenticate provider accounts, fill private console forms, create credentials, grant consent, or submit approval requests. We probed public setup entry points and stopped at the authentication boundary. See [the evidence record](evidence/VALIDATION.md).

## Verification

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run verify:sources
```

- Backend tests cover guide/citation invariants, missing configuration, malformed requests, access control, generation failure, concurrency limits, export, and disk persistence across app instances. Model calls are **mocked** in these tests.
- Playwright uses the actual production build on port 3100, checks desktop/mobile navigation, filtering, checklist persistence, export, absent-key behavior, recovery states, and captures screenshots.
- Source checks record HTTP status, redirects, title, content hash, and check time. A 200 response establishes availability only. Substantive source review is documented separately.
- A real unfamiliar-app generation was attempted with OpenAI, which returned HTTP 429, `credit_balance_exhausted` / `insufficient_quota`; no live guide was produced. Gemini was subsequently added as a free-tier alternative and verified with fixture API responses. A real Gemini generation still requires a key and must be tested before submission. No authenticated provider setup has been validated.

## Deploy and share

On Vercel, the Vite frontend uses an Express function and a private Vercel Blob store for generated guides. Research runs within the request; configure Gemini and Tavily keys as server environment variables and connect the Blob store. The function uses a 300-second maximum. A successful health check is `GET /api/health`. Rate limits are per function instance, not a distributed quota. For local development the app uses the filesystem and an in-memory job queue.

A Dockerfile is included:

```sh
docker build -t oauth-atlas .
docker run --env-file .env -e DATA_DIR=/app/data -p 3000:3000 -v atlas-data:/app/data oauth-atlas
```

The Docker volume keeps local container guides across restarts. Vercel deployments instead require the connected Blob store.

## Limitations and next steps

- Live output can be incomplete or wrong even when its citations are valid. Human source review is required before treating a generated guide as trusted.
- Research uses public web search, not an authenticated browser. Access-restricted docs, provider-specific account eligibility, review queues, and assessment prices may remain unknown.
- Model calls have a 100-second timeout each, no automatic retries, and bounded output. Public generation is limited to eight requests/IP/hour and two active jobs per process. These are modest demo controls, not a complete billing system.
- Local jobs are in memory and are lost on process restart. On Vercel, research runs in the request and guides persist in Blob. The first 100 generated guides appear in the library; direct links remain available.
- No automatic source refresh, editing, private guides, user accounts, or multi-user checklist sync. Do not include confidential information in generation input.
- Scaling to 100 guides needs a review queue, scheduled freshness checks, claim regression checks, and tested provider flows. A schema alone is not a verified library.

## Repository map

`src/` UI · `shared/library.ts` curated guides · `shared/schema.ts` validation contract · `server/provider.ts` provider selection · `server/research.ts` OpenAI agent · `server/gemini.ts` Gemini agent · `server/app.ts` API · `server/store.ts` persistence · `tests/` checks · `evidence/` source records and screenshots.

## Tavily research mode
The current configuration uses SEARCH_PROVIDER=tavily. Add TAVILY_API_KEY alongside the existing GEMINI_API_KEY. This mode uses two basic Tavily searches and one Gemini structured-output call per guide, with no Google Search tool. Source excerpts are untrusted input; cited URLs must appear in Tavily results. Live validation is pending a Tavily key. Previous Google-grounding instructions above describe the optional legacy mode.

