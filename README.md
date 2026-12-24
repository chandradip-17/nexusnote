# NexusNote AI

**Capture anything. Connect everything. Act on knowledge.**

NexusNote turns notes, PDFs, recordings and meeting transcripts into one connected workspace. Its main feature, **Knowledge Fusion**, reads a note against everything else you have written. It returns a summary, concepts, related notes with the evidence for each link, tasks and open questions. Everything it finds is a suggestion until you accept it.

The app runs with no accounts and no API keys. A demo workspace for a fictional startup opens on first launch, and a three-minute tour walks through it. The matching talk is in [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

## Quick start

You need Node.js 22 or later.

```bash
npm install
npm run dev
```

Open http://localhost:3000 and choose **Start the tour**.

For a presentation, use the production build. It is faster and shows no developer overlay:

```bash
npm run build
npm start
```

## Two ways to run it

| | Demo mode (default) | Live mode |
|---|---|---|
| AI | A built-in engine in the browser. Results are marked **Simulated AI** | Claude. Results are marked **Claude** |
| Storage | This browser (IndexedDB) | Neon Postgres, once you sign in |
| Search | Words plus related concepts, on the device | Full-text search, plus vector search if embeddings are set |
| Voice | Record, play back and type up, or use a labelled sample | Recordings are transcribed |

Each service is optional and works on its own. For example, you can add only a Claude key and keep notes in the browser. **Settings** in the app shows what is connected, and can switch back to simulated AI for a rehearsal.

The demo engine does not generate language. It ranks, quotes and arranges what the notes already say. The tour's question has a prepared answer, which is used only while the notes it cites still contain the quoted passages.

## Environment variables

Copy `.env.example` to `.env.local` and fill in what you need. Restart the server afterwards.

| Variable | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Turns on Claude. Create a key in the [Claude Console](https://platform.claude.com) |
| `ANTHROPIC_MODEL` | Defaults to `claude-opus-5-6` |
| `AI_REQUESTS_PER_MINUTE` | Limit per person or IP address. Defaults to 20 |
| `ALLOW_ANONYMOUS_AI` | In production, AI routes need a signed-in user. `true` removes that check |
| `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, `NEON_DATA_API_URL` | Turn on accounts and cloud workspaces. All three are needed |
| `EMBEDDING_PROVIDER`, `EMBEDDING_API_KEY` | `voyage` (a model API key from MongoDB Atlas) or `openai` |
| `EMBEDDING_API_URL`, `EMBEDDING_MODEL` | Optional overrides. The model must return 1024 dimensions |
| `TRANSCRIPTION_API_KEY`, `TRANSCRIPTION_API_URL`, `TRANSCRIPTION_MODEL` | Any service that accepts OpenAI's `/audio/transcriptions` format |

None of these values reach the browser. The app never needs the database password or connection string.

Notes on Claude:

- `claude-opus-5-6` needs 30-day data retention. If your organization uses zero data retention, set `ANTHROPIC_MODEL=claude-opus-5-5`.
- Refusal fallbacks are on. If a safety classifier declines a request, the API can retry it on another Claude model. This is the `fallbacks` option in `src/lib/ai/server/claude.ts`.
- When live AI is on, text from the notes involved is sent to Anthropic's API.

## Neon setup

Accounts and cloud workspaces use [Neon](https://neon.com): Postgres with pgvector, Neon Auth for sign-in, and the Data API for queries.

1. Create a project. On its production branch, turn on **Data API** with Neon Auth as the provider. This creates the `neon_auth` and `auth` schemas that the migration needs. You can leave the default table grants off, because the migration sets its own.
2. Run the files in `db/migrations` in the SQL Editor, in order: `0001_init.sql`, then `0002_identity.sql`.
3. Copy the Auth URL and the Data API URL into `.env.local`, and generate a cookie secret:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```

4. Restart the app and create an account at `/login`. Your first workspace is created for you.
5. Optional: run `db/seed.sql` in the SQL Editor to add the demo workspace to your account.

People can sign in with a password or with a code sent by email. New accounts don't have to confirm their email unless you turn that on in Neon Auth, and the sign-up page does not have a confirmation step yet. Codes are sent from Neon's shared address, which is meant for testing. Set up your own email provider in Neon Auth before a public launch.

Restart the app after changing these settings. For a production server, build again too, because the build decides whether to offer accounts.

**"Couldn't reach your cloud workspaces", or `NETWORK_DNS` in the server log:** some routers and internet providers refuse to look up `*.aws.neon.tech`. Set the DNS server of the computer that runs the app to `1.1.1.1` or `8.8.8.8`. Visitors to a deployed site are not affected, because their browsers only talk to your site.

## Deployment

The app is a standard Next.js server, so it runs on Vercel or any host with Node.js 22 or later.

1. Import the repository and set the environment variables you need.
2. The build command is `npm run build` and the start command is `npm start`.
3. If you use Neon, add `https://YOUR_DOMAIN` to the trusted domains in Neon Auth. Sign-in fails with "Invalid origin" without it.
4. Serve it over HTTPS. Browsers only allow microphone access on HTTPS or localhost.

A deployment with no variables set is a complete demo. Each visitor gets their own copy in their own browser.

### Rate limits

AI, search and transcription routes are rate limited. The counters are held in memory, which is accurate for one server process. On serverless hosts each instance counts separately, so the real limit is higher. Before opening live AI to the public, replace `createRateLimiter` in `src/lib/validation/rate-limit.ts` with a shared store such as Redis, and set a spend limit in the Claude Console.

## Architecture

```text
Browser
  Screens (src/app/(app), src/components)
     |
  Workspace store (src/stores)          one write path, debounced autosave
     |                    \
  Repository               AI client (src/lib/ai/client.ts)
  (src/lib/database)         |                     |
   |            |          Built-in engine      API routes (src/app/api)
  IndexedDB   Neon         (src/lib/ai/local)      |
              (row-level                         Claude, embeddings,
               security)                         transcription
```

- **Local first.** Screens read from memory, so typing and navigation never wait for a network. Changes are compared row by row and written to IndexedDB or Neon. If a tab closes mid-save, the last edits are recovered on the next visit.
- **One contract, two engines.** The built-in engine and Claude return the same shapes, defined with Zod in `src/lib/ai/schemas.ts`. Every screen works the same way with either.
- **Fusion.** Retrieval picks candidate notes, the engine analyses the note against them, and the result is checked before it is stored. A connection is dropped if it points at a note that was not a candidate, or if its quotes do not appear in both notes. Results are cached by content hash, so unchanged notes are not analysed twice.
- **Assistant.** Notes are split into passages by heading and PDF page. The best passages go to Claude as documents with citations turned on, and each citation opens its passage. If nothing relevant is found, the assistant says so.
- **Graph.** Nodes and edges are derived from stored notes, concepts, tags, collections and connections. Large workspaces open with the most connected notes, and you can expand from there.
- **Study.** Cards are scheduled by spaced repetition, in `src/lib/study`.

### Security

- API keys stay on the server.
- The session is kept in an HTTP-only cookie. The browser gets a short-lived token for database requests, which go through `src/proxy.ts` to the Data API.
- Row-level security covers every table, and foreign keys stop rows from linking across workspaces.
- Note and PDF text is passed to the model as data, with instructions to ignore commands inside it. Model output is validated and is never run as HTML.
- Requests are checked with Zod and limited in size. PDFs can be up to 15 MB and 200 pages, and recordings up to 20 MB.
- PDFs are read in the browser. The original file is not uploaded or kept, only its text.
- A content security policy is set in `next.config.ts`.

### Project layout

```text
src/app            routes and API handlers
src/components     screens and UI, grouped by feature
src/lib/ai         schemas, built-in engine, Claude client
src/lib/retrieval  passages, ranking, server search
src/lib/database   IndexedDB and Neon repositories
src/lib/demo       the sample workspace
src/stores         workspace, UI and chat state
db                 schema migration and demo seed
tests              unit, API, database and browser tests
```

## Tests

```bash
npm run check      # types, lint, unit, API and database tests
npm run build
npm run test:e2e   # browser tests, against the build
```

- Database tests run the real migration and seed file in an in-process Postgres with pgvector. Docker is not needed.
- API tests use mocked Claude responses, so they cost nothing.
- Browser tests use the Chrome already on your machine. Set `E2E_CHANNEL=msedge` for Edge, or `E2E_PORT` to change the port from 3217. They cover demo mode and never contact Neon or Claude.
- `db/seed.sql` is generated from `src/lib/demo`. After changing the sample notes, run `npm run seed:sql`.

## Known limits

- Two devices editing the same cloud note at once: the last save wins. There is no live collaboration.
- Scanned PDFs without a text layer cannot be read, because there is no OCR.
- The demo workspace lives in one browser. Clearing site data removes it. **Settings** can download every note as Markdown.
- "Save as PDF" uses the browser's print dialog.
