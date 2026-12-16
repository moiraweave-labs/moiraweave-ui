# MoiraWeave UI

Follow a message from the conversation to its run, inspect events and
artifacts, and check deployment health. The dashboard talks to the
MoiraWeave API Gateway. The worker communicates with the agent runtime.

[Run the stack](https://moiraweave-labs.github.io/moiraweave-docs/quickstart/) · [Try Ollama](https://moiraweave-labs.github.io/moiraweave-docs/local-assistant/) · [Develop the UI](#development)

![A local assistant answering a follow-up question in the agent console](assets/conversation.png)

Use **Inspect** on a reply to view that turn. Open **Operations** if a
message stays queued or the agent stops responding.

![Operations showing worker, Postgres, Redis and vector store checks](assets/operations.png)

## Create a model agent

[Configure a model provider](https://github.com/moiraweave-labs/moiraweave#create-a-model-agent)
on the gateway and worker. As an administrator, open **Agents → New agent**.
Enter a unique name and choose a provider. Select a chat model from the list
or choose **Enter ID**. Refresh the list after adding a model. If the gateway
cannot reach the catalog, enter the model ID manually.
Use instructions to set the assistant’s behavior. Keep API keys on the server.

![Creating an Ollama agent with Gemma and a one-word response instruction](assets/new-model-agent.png)

For a model that supports function calling, optionally check **Use built-in
MCP tools**. This enables arithmetic, date differences and UTC time. Try
“Use calculate to multiply 1387 by 642.” Expand **Run details** to see
which tools ran and whether each call succeeded.

Choose **Create agent** and **Start session**. In this example, Gemma answered
“Lisbon” and used the session history to identify the country in a follow-up.
The provider receives up to 12 previous messages from the same chat.

![The new agent using context from the previous question](assets/native-chat.png)

## Limit access to external tools

Once an operator [configures an MCP server](https://github.com/moiraweave-labs/moiraweave/tree/main/examples/mcp),
select it under **Tool source** in **New agent**. Check only the tools the
agent needs. Changing servers clears the selection. External servers receive
tool arguments, and the model provider receives the results.

In this example, the agent checked stock for SKU A17. **Run details** shows
the server, the tool and the outcome alongside the answer.

![A successful inventory stock lookup returning 327 units](assets/mcp-inventory.png)

## Ask questions about session documents

Sign in as an administrator and open your own Ollama or OpenAI-compatible
agent session with MCP tools disabled. Select **Document** and choose up to
eight files together. Use unique names and keep the combined text under
32,000 characters. Selecting a replacement set replaces all previous files.

The console reads UTF-8 text, Markdown and PDFs with selectable text.
It extracts PDF text in the browser and sends the file name and extracted
text to the gateway. Each PDF can contain up to 100 pages and weigh up to
10 MB. Unlock protected PDFs and run OCR on scanned pages before attaching.

Ask a question and expand the source below it. Compare the numbered
excerpts with the answer. A citation like `[2]` identifies a section,
not a page number. Models can cite incorrectly.

Each direct or scheduled question sends up to three matching excerpts to
the configured model provider. Use only material you can share with that
provider and anyone who can inspect the run. Removing or replacing a file
preserves prior run inputs, replies and chat history. Start a new session
to ask questions without that history.

![Gemma cites an excerpt from launch.pdf alongside a Markdown source](assets/session-library.png)

Open the document count to check the search mode, replace files or remove them.
Keyword mode uses terms from the question. Semantic mode uses the gateway's
local embedding model. This feature requires the session document API.

## Schedule a message

Sign in as an administrator and open one of your sessions under **Agents**.
Select **Schedule**, enter a prompt and choose a future time in the displayed
time zone. Send it once or repeat every 15 minutes, hour, 24 hours or 7 days.
The gateway keeps sending messages when the browser is closed.

![Schedule dialog for an hourly message to Atlas](assets/schedule.png)

Open **Scheduled** to edit or pause. To resume, open **Schedule**, check the
next delivery time and select **Resume**. This sends only the time to the
gateway and skips deliveries missed during the pause. It requires a gateway
with the `/schedule/resume` endpoint. If another tab resumed the schedule
first, review the refreshed state before trying again.

To replace the message or interval, select **Edit message or repeat interval**
and choose **Save and resume**. Deleting the schedule preserves the
conversation. Use **View last run** to inspect the result. If delivery was
interrupted, check the chat before scheduling another message.

### Manage your schedules

Open **Schedules** to review your own sessions across agents. Filter by
agent name or status. Pause directly from a row or choose **Edit** to
change the message and delivery time. Select the agent name to return to
the conversation. The list refreshes every 15 seconds.

![Schedules for three agents with active and paused messages](assets/schedules.png)

### Review schedule alerts

The bell beside the logo and the browser tab show how many of your schedules
need attention. Select the bell to open **Needs attention** across all agents.
The console checks every 30 seconds while signed in as an administrator.
Browsers can delay checks in background tabs. Closing the console stops
checks. No browser notification permission or external messaging is required.

![Two scheduled messages needing attention in the agent console](assets/schedule-alerts.png)

Dispatch errors and failed or lost runs appear on the next check. Overdue
messages, unconfirmed dispatches and queued runs are flagged after five
minutes. Check the conversation before retrying an unconfirmed delivery.
Only the latest run counts for each schedule. A completed schedule means
the message was queued. Open **Last run** to see how execution ended.

Requires a gateway with the session schedules migration, `GET /v1/schedules`
and `GET /v1/schedules/attention`.

## Features

- Guided workload creation from templates plus next-step actions and advanced
  manifest registration
- Role-aware controls for `viewer`, `operator`, and `admin` credentials resolved
  through `/auth/me`
- Security console for persistent users, teams, team memberships, API keys,
  rotation, revocation, and one-time team-scoped secrets
- Run submission, run list, run detail, events, artifacts, and cancellation
- Agent sessions and chat with first-session CTAs, run status, latest event, and
  artifact links
- Channel ownership view for UI/API and runtime-owned integrations
- Operations Center with preflight checks, deployment plans, sync, and health
- Artifact Library filters by workload, session, run, and content type, with
  metadata preview, local/PVC content preview, downloads, run links, and copy
  actions

The CLI is still the entry point for workspace initialization, local file
generation, Docker Compose, Helm apply, and platform logs. The UI can request
preflight checks, deployment plans, and deployment record sync through the API
Gateway, but host execution stays with CLI, CI, or a future deployment operator.

## Development

```bash
npm ci
npm run lint
npm run dev
```

Set `VITE_API_BASE_URL` when the API Gateway is not served from the same origin:

```bash
VITE_API_BASE_URL=http://localhost:8000 npm run dev
```

## Tests

```bash
npm run lint
npm run test:e2e
```

The Playwright suite mocks the API at the browser boundary and verifies the
primary product loop: sign in, create a demo agent, start a session, send a
message, follow run status, inspect artifact metadata/content, and manage
security records.

## Build

```bash
npm run build
```

## Docker

```bash
docker build -t moiraweave-ui .
docker run --rm -p 3000:80 -e API_PROXY_PASS=http://host.docker.internal:8000 moiraweave-ui
```

The published image is `ghcr.io/moiraweave-labs/moiraweave-ui:latest`. The
default container expects the API Gateway to be reachable as
`http://api-gateway:8000`, which matches the Compose network generated by the
CLI. Override `API_PROXY_PASS` for other deployments.

## Related Repositories

- [moiraweave](https://github.com/moiraweave-labs/moiraweave)
- [moiraweave-cli](https://github.com/moiraweave-labs/moiraweave-cli)
- [moiraweave-docs](https://github.com/moiraweave-labs/moiraweave-docs)
