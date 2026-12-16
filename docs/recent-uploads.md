# Recent uploads

The protected `/recent-uploads?page=1` page lists the signed-in user's submissions
using `GET /submissions?scope=mine&offset=...`. It shows 25 entries per page,
newest first, with Previous/Next controlled by `has_more`. Invalid page values
default to one. Refresh returns to the first page.

Each keyboard-accessible expandable entry shows title, type, submission timestamp,
file count, declared size, and the backend status. Expansion reveals description,
date captured/taken and individual filenames, sizes, and storage states. Dates
captured remain date-only; submission timestamps use the browser's local timezone.
Saved, Uploading, Incomplete, and Expired submissions all appear. Expired entries
do not imply their previously stored bytes are still available. Leaving an upload
page does not continue a transfer; this history page does not resume uploads.

Download is available only for stored files in Saved submissions. Each click
requests a fresh five-minute link from the existing authenticated file-access
endpoint, then starts a normal browser download without loading file bytes into
JavaScript. URLs are not persisted or logged. API errors appear inline, and the
user can request a fresh link by clicking Download again. A started download is
not presented as a completed transfer.

Query keys include user, session, and page. The existing session-scoped provider
clears cached state when accounts change, and settled upload attempts invalidate
history. The shared Upload/Recent uploads header and saved-upload link preserve
the upload form's navigation warning. Existing API authorization beyond personal
list filtering is unchanged: broader sharing/privacy policy is a separate decision.

Verification: 22 frontend tests, 18 backend tests, frontend lint, and production
build pass. Backend history tests use an isolated in-memory database and mocked
storage; no developer data or live bucket is touched. Tests cover personal scope,
ordering/pagination, malformed responses, safe fresh download URLs, and incomplete
download rejection. The build reports a non-blocking main-chunk size warning.
Invited-account browser checks for responsive/keyboard use, account switching,
new uploads appearing, and actual downloads remain unverified.
