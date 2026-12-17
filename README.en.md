# Otter — AI Browser Copilot

English | [中文版](README.md)

Otter is an AI browser copilot that keeps reading and writing in one loop: save selections, explain vocabulary, and rewrite text into natural English directly on the page.

## Why this exists

Most English tools are isolated apps. Otter is browser-native: the Chrome extension is the only product UI, and the FastAPI backend is a swappable implementation detail.

## Core capabilities

- Selection save with source context
- AI explain with sentence context
- Chinese/broken-English to native-English rewrite (multi-style)
- Hover explain with debounce

## Architecture

- Extension UI only (`extension/`)
- Backend client abstraction (Local/Hosted)
- FastAPI backend (`server/`) for persistence + LLM calls

## Quick start

1. Start backend:
   - `cd server`
   - create venv, install requirements, configure `.env`
   - `./run.sh` (defaults **`127.0.0.1:8000`**; **`--reload`** makes uvicorn restart when server code changes—no manual restart). Override: `./run.sh --host 127.0.0.1 --port 8000`, or env `OTTER_HOST` / `OTTER_PORT`. From repo root: `./server/run.sh`.
2. Build extension (**from the repo root**):
   - **Recommended**: `./otter-extension.sh` (see `./otter-extension.sh help`)
   - First-time: `./otter-extension.sh install`, then `./otter-extension.sh build`
   - **Defaults**: unpacked extension → **`build/extension/`**; zip → **`build/releases/otter-extension.zip`**
   - Custom output: `./otter-extension.sh build -o /path/to/unpacked`, `./otter-extension.sh pack -o ~/Downloads` (directory → zip name inside), or `pack -o ./out/foo.zip`
   - Pin build dir for pack: `./otter-extension.sh pack --dist ./out/ext -o ./out/foo.zip`
   - Unpacked only, no zip (e.g. VMware share): `./otter-extension.sh pack -o /mnt/hgfs/Share --no-zip` → **`/mnt/hgfs/Share/otter-extension/`** (or use `--dist` for an explicit path)
   - Equivalent: `npm run install:extension`, `npm run build:extension`, `npm run pack:extension` (root `package.json`)
   - If you run `npm run build` **inside `extension/`**, output stays **`extension/dist/`** (local dev workflow)
3. Load **`build/extension/`** in `chrome://extensions` when using the root scripts; load **`extension/dist`** if you built inside `extension/`.
4. In extension settings, set Local mode + `http://localhost:8000`.

## More docs

- Build troubleshooting: `docs/build-troubleshooting.en.md` / `docs/build-troubleshooting.md`
- Architecture: `docs/architecture.en.md` / `docs/architecture.md`
- Privacy: `docs/privacy.en.md` / `docs/privacy.md`
- Extension icons: `docs/design-icons.md`

## Backend settings and upgrades

Copy `server/.env.example` to `server/.env`. Process variables take precedence. Restart after changing configuration or templates. Scripts bind to loopback by default. Configure authentication and TLS before allowing other hosts.

- An explicit `LLM_API_KEY` takes priority. Otherwise only the selected provider's key is used. Set `LLM_BASE_URL`, `LLM_MODEL` and `LLM_API_KEY` for `openai_compatible`. Anthropic defaults to `claude-sonnet-4-6`.
- Explain and rewrite share a per-process limit of 60 requests per identity per minute (`OTTER_AI_RPM`) and a 12-second model deadline (`OTTER_AI_TIMEOUT`). The extension waits 15 seconds. Input text is limited to 5,000 characters.
- Authentication is optional for local use. Set `OTTER_EXTENSION_KEY` for a single user or `OTTER_USER_KEYS` to a JSON object mapping names to distinct random keys for multiple users. Configure the corresponding extension key in Local mode. Hosted mode never sends that key. The server scopes records by identity. Unassigned records stay unassigned. Local IndexedDB is shared within a browser profile.
- Upgrade the backend before refreshing the extension. Old server IDs cannot be matched automatically and an edit may create a new server row. Local saves are authoritative. The extension retries transient failures once while running. The server accepts client UUIDs and preserves edits on replay.
- `GET /api/v1/words?limit=100&offset=0` returns an array ordered by descending creation time and ID, with up to 500 rows per request. Pass the returned `X-Next-Cursor` as `cursor` on subsequent requests, omitting `offset`. The last page has no cursor header. Cursors are scoped to the authenticated user.
- Match `X-Request-ID` with the error log. Error bodies include `code`, `detail` and `request_id`. Unexpected body fields return 422 without consuming AI quota. For 429 responses, `rate_limit` indicates the local limit and `provider_rate_limit` the upstream limit.
- Templates are validated and cached on startup. Custom templates must keep the corresponding default placeholders. A missing or invalid template returns 503 for the affected AI endpoint. Word storage remains available.
