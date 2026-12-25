# Usage header

Shows one compact usage chip in the conversation header. The chip follows the session's selected model provider, including ChatGPT (`openai-codex`), Command Code, Grok (`xai`), or Google Vertex. Other providers stay on Command Code. Hover or tap the chip for a breakdown of all four.

- ChatGPT shows the Codex subscription limits returned for the current account, with usage, remaining percentage and local reset times. The host prefers DSH OAuth. It can use Codex CLI login when DSH is unconfigured or the DSH grant has expired and the accounts match. OpenAI API keys do not supply subscription limits.
- Command Code reads `COMMANDCODE_API_KEY` on the Host and queries Command Code's own `/alpha/*` endpoints.
- Grok reads the account status exposed by `dsh-llm-xai-oauth` (`/api/llm-xai-oauth/account`), which shares the local Grok CLI login.
- Google Vertex reads the `llm-pi-ai/google-vertex` credentials (project, location and application credentials) and queries Google Cloud Monitoring for project token usage today and this month. Vertex is pay-as-you-go and Google reports no meaningful quota percentage for these models, so the chip shows today's token count instead of a percentage; hover shows today and month input/output tokens. If the configured service account cannot read Monitoring metrics (it needs `roles/monitoring.viewer`), the Host falls back to the local `gcloud` application-default credentials.

The browser only receives normalized usage numbers, project labels, and reset/dimension names. Keys and tokens stay on the Host.

## Optional Vertex credit estimate

To enable a local estimate, add `vertex-credit.local.json` next to `index.js`. Use numeric fields `totalKrw`, `usedKrw`, `inputUsdPer1M`, `outputUsdPer1M`, `krwPerUsd` and ISO date strings `baselineAt`, `expiresAt`. Git ignores this file. Without it the header displays token counts.
