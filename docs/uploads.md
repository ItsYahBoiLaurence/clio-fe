# Document and video uploads

The authenticated home page has document and video cards that reveal an inline
form. Each form keeps its own draft while switching. Documents require a title;
videos require a title and date taken. Descriptions are optional, and document
capture dates are optional. Dates are sent as `YYYY-MM-DD`, without timezone conversion.

Users can select multiple files repeatedly or drop files onto the picker, remove
files, and edit metadata before starting. Selecting the same name/size/modified
time twice does not add it again. Invalid additions leave the existing selection
intact. `/upload-policy` supplies formats, counts, per-file and total size caps.
The backend remains authoritative. Metadata and attachments are fixed once an
attempt starts; new attachments require a new submission.

## Request flow

1. GET `/upload-policy` with a current Clerk Bearer token.
2. POST a JSON manifest to `/submissions/documents` or `/submissions/videos` with
   `Idempotency-Key`. The manifest contains `title`, nullable `description`,
   nullable `captured_on`, and `files: [{filename, size_bytes}]`.
3. POST `/submissions/{id}/files/{fileId}/parts?start={number}` for signed URLs.
   Slice each file using `part_bytes`, uploading sequential parts through a
   separate Axios client. Storage PUTs have no Clerk token or cookies. URLs are
   refreshed before the backend's 15-minute expiry.
4. POST `/submissions/{id}/files/{fileId}/complete`. A completed byte transfer is
   shown as Confirming until the backend confirms `stored`. Only an overall
   `Saved` response establishes success.
5. POST `/submissions/{id}/activity` every minute while active, and best-effort
   `{failed: true}` when interrupted. The backend expires unfinished submissions
   after 24 hours of inactivity.

Retries are explicit. Keep the same idempotency key after uncertain creation;
read submission detail on subsequent retries; skip confirmed files; retain
acknowledged part numbers; retry confirmation when its response was uncertain.
Stop upload aborts the browser requests. It does not delete server-side files.
Drafts and checkpoints exist only in memory and are cleared on session changes.
Navigation/reload warns about unfinished drafts. Reload/closing loses the local
files and checkpoints; cross-reload recovery is not implemented.

## Backend prerequisites

The existing backend upload implementation uses PostgreSQL and Backblaze B2.
Install its declared dependencies, configure its database/B2 environment, and run
the additive schema setup from `clio-be` with
`venv\Scripts\python.exe -m app.uploads`. This frontend change does not execute
migrations or change backend credentials, permissions, or bucket configuration.

FastAPI CORS must permit POST and the Idempotency-Key header (the current backend
code does). Separately, the B2 bucket needs S3 CORS allowing PUT and Content-Type
from both supported local origins (`http://127.0.0.1:5173` and
`http://localhost:5173`), plus actual deployment origins when deployed. Preserve
existing bucket rules. See [Backblaze S3 CORS](https://www.backblaze.com/docs/cloud-storage-enable-cors-with-the-s3-compatible-api).
Storage credentials remain exclusively on the backend; do not copy them into
Vite environment variables. This flow does not require browser-readable ETags:
the backend lists and verifies parts itself.

## Verification

Run `npm test`, `npm run lint`, and `npm run build` (use `npm.cmd` in PowerShell
when its execution policy blocks npm.ps1). Unit tests mock API/storage requests
and verify policy validation, chunking, progress, idempotency, explicit retry,
lost-response recovery, cancellation, and separation of API/storage credentials.

With an invited Clerk account, verify successive additions preserve metadata,
removal, invalid selections, both forms, mobile/keyboard use, and an actual
multi-part upload. Interrupt the connection, explicitly retry, stop an upload,
and verify receipt only after backend confirmation. Verify sign-out clears the
drafts. An API 503 or storage CORS rejection is a failed upload, never success.

Build/lint and 17 frontend tests passed during initial implementation. Browser inspection
found the app signed out at the rendered login screen; authenticated form use and
live PostgreSQL/B2 transfers remain unverified. History, file access UI, Fathom,
transcription, AI generation, and external publishing are outside this release.

## Upload 503 repair (2026-12-15)

The backend database URL had an unsupported `pgbouncer=true` parameter, its
submission table was missing, and its bucket setting targeted `clio` instead of
the existing `clio-bucket`. The repair removes that URL option, disables psycopg
prepared statements for the current transaction pooler, applies the additive
schema setup, and corrects the bucket name. Both local origins now pass actual
storage PUT preflight after adding the bucket CORS rule. No frontend API shape
or authentication transport changes are required. Persistent 503 feedback now
directs users to an administrator while preserving their selected files.
See `../../clio-be/docs/uploads.md` for backend setup and safe error diagnostics.
Live database/B2 smoke checks saved grouped documents and a two-part synthetic
video payload, and confirmed idempotent creation. Test artifacts were removed.
Those checks used an isolated authentication override; real Clerk browser sign-in
and transfers remain a separate verification step.
