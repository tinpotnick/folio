# Cloud storage sources (hosted sync for folio documents)

## Status: proposed (2026-11-29) - design only, no implementation yet

## Decision

Folio gains optional cloud sources alongside the existing local
sources (web File System Access, desktop Tauri paths, downloads). A
document opened from a cloud source is still one plain Markdown file
end to end: the cloud is a sync target, never a render dependency
(ADR-0005; docs/specs/web-files.md). Every provider sits behind ONE
interface (`CloudProvider`, planned at `src/cloud/`) next to the
existing `FileSource` (`src/file-source.ts`), and all conflict
handling reuses the save-time machinery of
docs/specs/save-conflicts.md unchanged.

Non-negotiables:

- **Doc-blind hosting.** The hosted web app stays static; no folio
  server ever receives, stores, or proxies document bytes. OAuth
  tokens and storage credentials live in browser memory
  (sessionStorage at most, cleared on tab close), never in
  localStorage, never sent to the folio origin.
- **No new runtime dependency** (ADR-0007): providers are
  hand-rolled `fetch` + REST clients. Any future SDK needs its own
  ADR with license/maintenance rationale.
- **Format untouched.** What is stored remotely is the canonical
  Markdown (prettify-on-save, docs/specs/web-files.md), so the
  golden tests in tests/golden/ are unaffected.
- **Discoverability invariants** (ADR-0009): every user-visible entry
  point is a command-palette entry AND an in-app-help entry in the
  SAME commit, with a first-contact eval.

## Contract: the CloudProvider interface

One module per provider under `src/cloud/`, all implementing:

- `auth(): Promise<void>` - provider sign-in; tokens in memory only.
- `list(folder?): Promise<CloudEntry[]>` -
  `{ id, name, path, versionToken, mtimeMs, size }`.
- `stat(id): Promise<{ versionToken, mtimeMs, size } | null>` -
  cheap check, the cloud analogue of the local stat.
- `read(id): Promise<string | null>`.
- `write(id, text, { ifMatch }): Promise<{ versionToken } | Conflict>`
  - server-side conditional write where the provider supports it;
    `Conflict` maps the provider's 409/412 onto the existing
    save-conflicts flow.
- `share?(id, opts): Promise<ShareResult>` - optional; provider-native
  sharing (public link and/or specific users).
  `ShareResult = { url, mode: "link" | "users", role, expiresAt? }`.
  Providers without user-targeted sharing (S3-compatible) return
  link-only results (presigned GET URLs).
- `watch` is NOT part of the interface yet (background change
  polling while a doc is open is a separate, later spec - see
  "Out of scope" in docs/specs/save-conflicts.md).

`sourceFor()` (`src/file-source.ts`) gains a cloud branch: a document
opened from a cloud source carries a `cloudRef = { connectionId,
fileId }` (Connections below) and gets `stat`/`read` from that
connection's provider instance; Save passes the last-seen
`versionToken` as `ifMatch`. Everything downstream - the stat quick
check, the hash fallback (`hashText`), the three-way diff3 merge, the
`#save-conflict-modal`, the Overwrite/Cancel choices - is unchanged.

### Version tokens and conditional writes, per provider

| Provider      | Version token                                    | Conditional write                                                                                |
| ------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Google Drive  | `etag` / `md5Checksum` from `files.get`          | `If-Match: <etag>` on `files.update`; else client-side hash check before write                   |
| Dropbox       | `rev` + `content_hash` from `files/get_metadata` | Client-side compare (Dropbox has no If-Match); the rev is bumped server-side per write           |
| GitHub        | blob `sha` from the Contents API                 | `PUT /contents/{path}` with current `sha`; stale/missing sha on an existing file returns **409** |
| S3-compatible | object `ETag`                                    | `PutObject` with `If-Match: <etag>` (S3 conditional writes); else client-side hash check         |

Save-time flow: re-stat the source; unchanged -> write as today;
changed -> read theirs, canonicalize, diff3 merge base/ours/theirs
(clean merge auto-applies and saves; conflicts -> the existing
modal); a server 409/412 on write -> fetch theirs, merge, retry
once, then the modal. A save never overwrites external changes
without a clean merge or the explicit Overwrite choice - the
invariant from docs/specs/save-conflicts.md, now server-enforced
where the provider allows it.

## Connections: many accounts per provider

A **connection** is one authenticated session with one account of one
provider, with a user-chosen label. Connections are keyed by
`connectionId`, NOT by provider: folio deliberately allows unlimited
connections per provider - two Google Drive accounts ("Drive (work)",
"Drive (personal)"), one Dropbox, three S3 buckets ("B2 main", "B2
archive", "MinIO LAN"). The single-inbox limitation some AI clients
impose must not exist here. Each connection keeps its own token or
credentials and its own label.

- The host keeps a connection registry:
  `{ id, provider, label, status }[]`. Non-secret settings (label,
  provider, bucket/endpoint, repo scope) may persist in
  localStorage; secrets and tokens never do (memory/sessionStorage
  only - see Security baseline).
- The open document binds to ONE connection:
  `cloudRef = { connectionId, fileId }`, so Save and the conflict
  check always hit the right account even when several connections
  point at the same provider.
- The local-first cache keys entries by `connectionId + fileId`.

## Connections UI

- Palette command "Connections..." (keywords: connect account cloud
  drive github dropbox s3 bucket service) opens the connections
  panel: one row per connection (provider, label, status - connected
  / token expired - Re-authenticate, Disconnect) plus an "Add
  connection" affordance per provider. Multiple simultaneous
  connections are the norm.
- "Open a document" (Ctrl+O) becomes a source chooser: "This
  computer" (native dialog on desktop, upload/picker on web -
  unchanged) plus one entry per connection, each opening an in-app
  file browser over that connection's `list()` with folder
  navigation. Opening a file sets the current source to its
  `cloudRef`.
- "Save the document" writes back to the current source (cloud:
  `write(id, ifMatch)`; local: unchanged). "Save a copy to..."
  targets any connection or a local file.
- A source badge in the toolbar/status shows where the open document
  lives ("Drive (work) - folder/name.md", "GitHub -
  owner/repo/path", "local - path"); clicking it reopens the chooser.
- Desktop: the same web UI inside the Tauri webview (ADR-0006); the
  native-dialog entry is unchanged; OAuth redirects may use a
  `folio://auth/callback` custom scheme. Persisting tokens to the OS
  keychain (Tauri stronghold plugin) is a follow-up that needs its
  own ADR (ADR-0007); the baseline is memory-only on every host.
- Every entry point above is a command-palette entry AND an
  in-app-help entry in the SAME commit, with a first-contact eval
  (ADR-0009).
- A cross-source "Recent documents" list on the welcome page is
  optional, later work on top of the draft store extended with
  source refs.

## Auth, per provider

Tokens are per-connection: multiple accounts of one provider hold
independent tokens. Provider specifics:

- **Google Drive:** Google Identity Services token client in the
  browser - no client secret, tokens never leave the client. Scopes:
  `drive.file` (files created by or opened with the app) +
  `drive.install` (for the "Open with" launch). Public Marketplace
  listing additionally requires OAuth verification + Marketplace app
  review (weeks); while unverified the app is capped at 100 users,
  which covers early traffic. CASA (third-party audit) applies to
  restricted scopes accessed _through a server_ - this design has no
  server in the data path, so it does not apply.
- **Dropbox:** OAuth 2.0 + PKCE (S256), public client, no secret.
  Scopes: `files.content.read` / `files.content.write`. App Center
  listing for discovery.
- **GitHub:** fine-grained personal access token (Contents
  read/write, scoped to selected repos) created by the user and
  pasted into folio; kept in memory only. The OAuth web flow is NOT
  usable from a pure SPA today (the token endpoint requires a
  client secret and lacks CORS headers) - if OAuth sign-in is wanted
  later, it goes through the relay (below). Public repositories are
  readable with NO auth (raw/Contents API, 60 req/hr), which enables
  zero-sign-in links: `?doc=gh:owner/repo/path@ref` (same pattern as
  the existing `?doc=` launch parameter).
- **S3-compatible (S3, Backblaze B2, Cloudflare R2, Wasabi, MinIO):**
  default is client-side SigV4 signing (hand-rolled, ~100 lines)
  with access key + secret in browser memory against a bucket whose
  CORS allows the hosted origin. Fallback when CORS cannot be
  configured: the relay mints short-lived (minutes TTL) presigned
  GET/PUT URLs. Keys are never persisted anywhere - not in the
  browser, not on the relay.

## Hosted deployment and the middleware (relay)

The hosted app remains the existing static Vite build + service
worker; it serves both the component and all client-side provider
code. The **optional relay** is a tiny edge worker (e.g. a
Cloudflare Worker) with exactly two jobs:

1. OAuth code exchange for providers that demand a client secret
   (GitHub today) - if/when GitHub OAuth is offered.
2. Presigned S3 URL minting for buckets without CORS (fallback
   above).

The relay sees tokens and URLs, **never document bytes**, stores
nothing, is TLS-only and rate-limited. With Drive (GIS), Dropbox
(PKCE), GitHub (PAT), and CORS-enabled S3, no relay is needed at all.
The desktop host runs the same web code inside the Tauri webview;
OAuth redirects there use a custom scheme (`folio://auth/callback`).

## "Open with" entry points

- **OS level (already shipped):** the installed PWA declares
  `file_handlers` for `text/markdown` (public/manifest.webmanifest)
  and opens launched files via `onWebLaunch` (`src/web-files.ts`).
  This also covers `.md` files inside local synced folders (Drive
  for desktop, Dropbox desktop, ...) with ZERO provider integration
  - that is Phase 0 and already works with save-conflict detection.
- **Google Drive web "Open with":** register via the Workspace
  Marketplace SDK with a Drive UI integration: Open URL + default
  MIME `text/markdown` / extension `.md`. On click, Drive redirects
  to the Open URL with
  `?state={"ids":["<fileId>"],"action":"open","userId":"...","resourceKeys":{...}}`;
  folio then GIS-auths (`drive.file`) and fetches via
  `files.get?alt=media`, saving back with `files.update` +
  `If-Match`. Requires OAuth verification + Marketplace review for
  the public listing.
- **Dropbox "Open with" (Extensions):** dropbox.com's Open-with menu
  is gated to whitelisted popular types (PDF, Office, images, video,
  DWG) - `.md` is not among them, so expect App Center discovery
  only, not the right-click entry, unless Dropbox extends the
  whitelist.
- **GitHub:** no third-party "Open with" exists on github.com.
  Exposure is link-based: public `?doc=gh:` URLs, README badges,
  awesome-list entries. (github.dev is GitHub's own editor - the
  differentiator is folio's semantic rendering, themes, and offline
  PWA, not raw text editing.)
- **S3-compatible:** no marketplace; exposure via dev/self-hosted
  communities.

## Sharing

Sharing is a per-provider capability exposed through the interface -
never through folio itself. Folio stays doc-blind: a folio share link
is only a POINTER to the provider object, and document bytes flow
viewer-browser <-> provider, never through the folio origin.

- **Per provider:**
  - **Google Drive:** `permissions.create` - anyone-with-link (reader,
    optionally commenter/writer) or specific users by email; `url` is
    the web link; revoke via `permissions.delete`.
  - **Dropbox:** `sharing/create_shared_link_with_settings` (viewer
    access, optional password/expiry) or invite collaborators; `url`
    is the shared link.
  - **GitHub:** sharing a file = repo visibility (public) or adding
    collaborators; `url` is the blob/raw URL. Folio pointer links
    (`?doc=gh:owner/repo/path@ref`) then work for anyone with NO
    sign-in when the repo is public.
  - **S3-compatible:** presigned GET URL with a TTL chosen in the
    share dialog. Making objects publicly readable is discouraged and
    not offered.
- **Folio pointer links:** `?doc=<provider>:<id>` (same pattern as
  the existing `?doc=` launch parameter and the `gh:` form above)
  renders the document in folio straight from the provider; it works
  without sign-in exactly when the underlying object is publicly
  readable (public GitHub repo, anyone-with-link Drive file via the
  export endpoint, presigned S3 URL).
- **Universal fallback, available from day one on every provider and
  offline:** the existing export (download `.md`, print-to-PDF -
  ADR-0025): "share" by sending the file.
- **UI:** palette "Share this document..." opens a dialog with the
  share URL (copy button), provider-specific options (anyone with
  the link vs specific people; reader vs writer), expiry where
  supported, and revoke. Default is reader/link-only; making a
  document public requires an explicit confirm naming what becomes
  public. Writer shares make external edits real, so the
  save-conflicts machinery (merge modal) is load-bearing - already
  specified above.
- **Security:** share links are bearer URLs - the dialog states that
  anyone with the link can read; presigned URLs carry their TTL;
  revoking removes access at the provider. No document bytes pass
  through folio in any mode.

## Provider matrix and phasing

| Phase | Provider                                                | Audience                                            | Auth                                                        | Version token / conditional write | Marketplace exposure                                  |
| ----- | ------------------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------- | --------------------------------- | ----------------------------------------------------- |
| P0    | Synced folders (Drive/Dropbox/OneDrive desktop clients) | -                                                   | none (local files)                                          | local stat (already implemented)  | none needed - works today via save-conflicts          |
| P1    | Google Drive                                            | ~2-3B users                                         | GIS token client, `drive.file`                              | etag/md5 + `If-Match`             | Workspace Marketplace "Open with" for `text/markdown` |
| P2    | GitHub                                                  | dev/markdown audience, incl. existing repo visitors | fine-grained PAT (memory-only); public read unauthenticated | blob sha + 409 on stale PUT       | none; `?doc=gh:` links + badges                       |
| P3    | Dropbox                                                 | 700M+ registered                                    | OAuth2 PKCE public client                                   | rev/content_hash, client-side     | App Center listing (Open-with menu excludes `.md`)    |
| P4    | S3-compatible (S3/B2/R2/Wasabi/MinIO)                   | self-hosted / low-cost niche                        | client-side SigV4 (memory-only) or relay presign            | ETag + `If-Match`                 | none; r/selfhosted word-of-mouth                      |

Each phase ships its palette entries ("Connections...", "Open from
Google Drive...", "Open from GitHub...", "Connect Dropbox...",
"Connect an S3 bucket...", "Save a copy to...") and in-app-help
entries in the same commit, plus first-contact evals.

## Local-first cache

Extend the IndexedDB draft store (`src/drafts.ts`) into a
per-source cache keyed by `connectionId + fileId`, holding the last
synced Markdown + version token (OPFS for image-heavy documents).
Opening a cloud document works offline from the cache; the cloud is
only ever a sync target (ADR-0005). The unsaved-draft flow is
unchanged.

## Security baseline

Minimal scopes per provider; tokens/keys in memory only
(sessionStorage fallback cleared on close); strict CSP on the
hosted origin; bucket CORS restricted to the hosted origin;
presigned URLs TTL of minutes; the relay logs no payloads and keeps
no state; PAT guidance in help: fine-grained, repo-scoped,
revocable, never shared.

## Future expansion (recorded, not in scope now)

- **OneDrive / SharePoint** via Microsoft Graph (`drive.file`-like
  per-item scope exists).
- **iCloud Drive** via CloudKit.js - needs Apple Developer
  enrollment; until then iCloud users use the P0 synced-folder path.
- **WebDAV / Nextcloud / self-hosted** - RFC 4918, `PUT` with
  `If-Match` (the mechanism docs/specs/save-conflicts.md already
  cites); strong self-hosted fit.
- **Other git hosts** (GitLab, Gitea, Codeberg) - same
  Contents-style pattern as GitHub.
- **Background change polling** while a doc is open, then
  multi-device - separate spec.
- **Live co-editing (CRDT over a channel)** - explicitly out of
  scope, per docs/specs/save-conflicts.md.

Adding any provider = one `src/cloud/<name>.ts` implementing
`CloudProvider`, its entry-point wiring, contract tests, and evals.
No core changes.

## Acceptance

- Per-provider contract tests (mocked HTTP): auth, list, stat, read,
  write, share, and the 409/412 conflict path feeding the diff3 merge.
- e2e (Playwright) open/save round-trip per provider against a mock
  server; WebKitGTK native case only if new modal focus behavior is
  added (the conflict modal is already covered by
  tests/webkitgtk/save-conflicts.js).
- First-contact evals: `evals/cloud-connections-first-contact.md`
  (connect two accounts of the same provider, open a file from each,
  save to each), `evals/cloud-share-first-contact.md` (share via link
  and revoke, using only visible affordances), then
  `evals/cloud-drive-first-contact.md`,
  `evals/cloud-github-first-contact.md`, (then Dropbox, S3) - an
  agent playing a new user connects a provider and saves using only
  visible affordances.
- Golden files byte-identical (no format change); `just lint`,
  `just test`, `just build` green.
- When the first provider ships, docs/specs/web-files.md's "cloud
  storage is a later, host-level addition" line is updated in the
  SAME commit, and ADR-0034 is written recording the
  `CloudProvider` interface + relay decision and the no-SDK
  rationale (ADR-0007).
