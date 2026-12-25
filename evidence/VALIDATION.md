# Evidence and validation record

Research date: **2026-12-23**. This record distinguishes source review, public entry-point probes, automated fixture tests, and real setup. No real setup has been completed.

## Claims checked against provider documentation

| Provider | Claim checked                                                  | Finding and product change                                                                                                                                               | Official source                                                                                                                                                                         |
| -------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub   | Does creating an OAuth app settle organization access?         | No. Organization access restrictions create a separate owner approval gate. The guide separates these decisions.                                                         | [Organization approval](https://docs.github.com/en/enterprise-cloud%40latest/organizations/managing-oauth-access-to-your-organizations-data/approving-oauth-apps-for-your-organization) |
| Slack    | Is unlisted distribution sufficient for any commercial launch? | The documented pilot path is not blanket permission for commercial distribution. The guide marks commercial review as a launch consideration.                            | [Distribution](https://docs.slack.dev/app-management/distribution/)                                                                                                                     |
| Gmail    | Does read-only mail access avoid restricted-scope review?      | No. gmail.readonly is restricted, while gmail.send is sensitive. Scope selection comes before time estimates.                                                            | [Scope table](https://developers.google.com/workspace/gmail/api/auth/scopes)                                                                                                            |
| Google   | Is developer effort the same as approval time?                 | No. Restricted-scope verification may take weeks and server handling can introduce an assessment. Setup and wait are separate fields.                                    | [Restricted scopes](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)                                                         |
| Notion   | Must a public integration be listed in the Marketplace?        | No. Listing is optional; installation audience is a separate creation-time choice. The guide avoids prescribing a review for every public connection.                    | [Public integrations](https://developers.notion.com/guides/connections-and-tokens/public-integrations/overview)                                                                         |
| Composio | Does every developer need to register their own provider app?  | No. A managed app can be available for the toolkit’s OAuth method. Ownership changes branding, scope coverage, and quota. It does not eliminate individual user consent. | [Managed versus custom](https://docs.composio.dev/docs/authentication/custom-app-vs-managed-app)                                                                                        |

Source review was performed through public provider documentation during implementation. These are bounded findings for the stated guide scenarios, not account-specific approval advice. The exact registration form behind login was not inspected.

## Practical setup boundary

The automated public HTTP probes in [source-checks.json](source-checks.json) contain timestamps, redirect destinations, response status and content hashes for 15 documentation URLs and four setup entry points.

- **GitHub:** registration entry redirected to GitHub login. No authenticated form fields were entered.
- **Google:** Cloud Console entry redirected to Google sign-in. No project or client was created.
- **Slack:** public app dashboard returned HTML. A 200 response does not prove dashboard access or a successful install.
- **Notion:** developer entry returned HTML. A 200 response does not prove an authenticated workspace or completed connection.

These are unauthenticated **HTTP entry-point probes**, not browser setup attempts. Account ownership, secrets, consent grants, and review submissions remain human handoffs. No provider was emailed or contacted.

## Effort estimates

The hands-on ranges are planning estimates for someone with a functioning backend/callback and access to the relevant accounts. They were not measured. They exclude building the integration itself, review preparation, external waiting, and paid assessment work. Unknown review timelines are explicitly unknown.

## Automated application checks

Initial build results: **production build passed; 7 backend tests passed; 14 desktop/mobile browser tests passed**, including automated WCAG 2 A/AA scans of the library, a guide, methodology, evidence page, and research dialog. Automated accessibility scans are not a complete accessibility audit. Screenshots were visually inspected. The original low-contrast secondary text and status colors were corrected before the passing run.

Backend tests exercise real Express routes and filesystem persistence using a fixture researcher. They do not prove OpenAI compatibility or live research quality. Browser tests exercise the built app, including a no-key state. The source-check command establishes reachability, not that a page supports every guide claim.

See [screenshots](screenshots/) for desktop and mobile captures. Run the commands in the README to reproduce checks.

## Live generation results

On 2026-12-23, an OpenAI request returned HTTP 429 with `credit_balance_exhausted` / `insufficient_quota`. No guide was produced in that attempt. The app later added Gemini and Tavily.

On 2026-12-25, the deployed app generated and saved a [Linear guide](https://oauth-atlas-chi.vercel.app/guides/eef2e66d-b6a9-45fb-9e7a-850f41d48c18) for a public SaaS that reads and creates issues. A manual comparison with [Linear’s OAuth documentation](https://linear.app/developers/oauth-2-0-authentication) identified an unsupported precise setup time and an overly broad write scope. Linear documents the narrower `issues:create` scope. The guide’s admin-approval claim also needs scenario-specific confirmation.

After the claim-verification change, a live [Dropbox guide](https://oauth-atlas-chi.vercel.app/guides/4b2d353f-c51f-4bc9-b043-40a93049e8fc) was generated for listing and uploading customer files. The UI reported 11 claims checked and 6 downgraded. Setup time was marked unverified. Some downgraded steps became generic, so a developer still needs to consult the [official OAuth guide](https://docs.dropboxapi.com/dropbox-api/docs/oauth). Its content-access section distinguishes App Folder from Full Dropbox. The 50-user review claim used a third-party source and remains unconfirmed here.

The verification pass compares model judgments and quoted search excerpts. Domain matching is heuristic. Search snippets can omit context and a matching quote cannot establish the entire claim. These runs demonstrate generation and sharing; they do not establish a completed OAuth registration, token exchange, or provider approval.
