# Clio decision backlog and architecture decisions

## Integration transcript read keys (2026-12-16)

User-approved plan: add owner-scoped Generate/Rotate/Revoke read-key controls to
Webhooks, with confirmations, one-time display and no plaintext in mutation/query
caches. Signing and read keys have distinct labels and purposes. Disabling revokes
read keys; reactivation requires a new one. Existing page activation stays intact.
See backend `docs/integration-transcripts.md` and frontend `docs/webhooks.md`.

## Register future callback hostnames (2026-12-16)

The user approved saving allowed callback URLs before DNS/receiver setup.
Registration help and validation feedback now distinguish URL validation from
delivery-time public DNS/availability checks. The existing delivery error field
shows sanitized DNS failures; registration/secret/activation behavior is otherwise
unchanged. No Zeto code or database migration is introduced. See `webhooks.md`.

## Webhook management interface (2026-12-16)

Accepted through the user's approved interface plan and implementation request:
dedicated protected Webhooks navigation/page, create/list/disable/reactivate,
paginated delivery history and retry of Failed work. URL changes use replacement
registration. Backend options govern availability/event choices/allowed hosts.
Secrets live only in transient component state, outside query/mutation caches.
Reactivation rotates the secret and cancelled deliveries stay cancelled. The
backend adds pagination metadata/event envelopes and DELETE CORS. No new schema,
Zeto implementation, global administration or test-event sender. See `webhooks.md`.

Created: 2026-12-15. Source: the frontend requirements captured in `../AGENTS.md` and the request to work through decisions one at a time.

D01's enrollment policy, D04's authentication transport, and D05-D11's frontend upload implementation are **Decided**. Other tasks remain **Open**. See the upload implementation update below for the accepted defaults and live verification limits. Confirmed requirements remain in `../AGENTS.md`; this backlog does not authorize additional features.

## Working through the backlog

Discuss one task at a time. Record the user's choice or verified backend agreement under that task, with its date, source, rationale, and relevant consequences. Use statuses **Open**, **Proposed**, **Decided**, or **Deferred**. A proposal or an unanswered question is not a decision. Mark deferred items with a revisit trigger.

When a decision changes confirmed guidance, update `../AGENTS.md`. Track implementation separately: a decided task does not mean its code exists. Never invent backend details to complete a task; record missing evidence and continue with independent decisions when useful.

## MVP decisions, in discussion order

| ID | Status | Decision task | What resolves it |
| --- | --- | --- | --- |
| D01 | Decided | Decide who can enroll | Invitation-only enrollment. Who may issue invitations and manage access remains open under D03. |
| D02 | Open | Choose the sign-in method | Generic Clerk SignIn UI is implemented. Enabled sign-in methods, company identity provider, and any fallback still need a choice in the shared Clerk application's Dashboard. |
| D03 | Open | Define MVP authorization | Decide whether all approved users share permissions or need distinct roles; specify allowed actions, who may issue invitations/manage access, and who enforces permissions. Do not infer recording-access rules from this choice. |
| D04 | Decided | Agree frontend-to-FastAPI authentication | Use the current Clerk session token as a bearer token; FastAPI verifies it and returns 401 if rejected. GET /auth/me returns `{user_id: string}`. Local origin and configurable backend CORS are implemented; production origins and any role-specific 403 contract remain open. |
| D05 | Decided | Document upload protocol | Declare the complete group, upload files in signed parts, then confirm through the backend; same-page explicit retries only. |
| D06 | Decided | Document ingestion API | Consume the existing `/submissions/documents`, parts, complete, detail, and activity endpoints. See `uploads.md`. |
| D07 | Decided | Document validation limits | Consume `/upload-policy`; backend remains authoritative. No new client-only format or size caps. |
| D08 | Decided | Document submission outcome | Backend-confirmed Saved receipt, filenames, and explicit retry/new-submission actions. |
| D09 | Decided | Video upload integration | Consume the existing direct-to-B2 backend workflow. Broader infrastructure, retention, and access decisions are not changed. |
| D10 | Decided | Video form and limits | Required title/date taken, optional description, multiple videos, and runtime backend policy. No client duration limit. |
| D11 | Decided | Video ingestion API and MVP outcome | Existing `/submissions/videos` with the same signed-part/confirmation workflow and Saved receipt; keep the page open. |

## Later workflow and scope decisions

These questions remain open; listing them does not add them to the ingestion MVP. Revisit when their capability is scheduled or an MVP task actually depends on them.

| ID | Status | Decision task | What resolves it |
| --- | --- | --- | --- |
| D12 | Open | Define processing updates | Decide whether the frontend exposes downstream processing; if included, agree real backend statuses, error handling, and delivery/polling contracts for the shared video/Fathom processing engine. |
| D13 | Open | Define history and results scope | Decide whether submission history and detailed results screens are required, and what backend data and interactions each needs. |
| D14 | Open | Define recording access | Agree who can access stored recordings and how access is enforced and represented in generated references. Resolve before exposing recording links. |
| D15 | Open | Choose publishing behavior | Choose review/editing before publishing versus automatic publishing; define the user interaction if review is included. Revisit before Google Drive/Slack publishing implementation. |
| D16 | Open | Agree external publishing contracts | Confirm Google Drive folder-selection behavior and Slack destinations, integration ownership, and success/failure responses when these future capabilities are scheduled. AI-selected Drive folders and Slack sharing remain eventual goals. |

Fathom is a backend ingestion source, not a confirmed third upload choice. Its backend endpoint and ingestion contract also remain undecided; revisit with the backend when Fathom ingestion is scheduled, without adding a frontend flow by default.

## Decision records

### D01 - Invitation-only enrollment

Status: Decided
Date: 2026-12-15
Source: Explicit user choice: "invite only"
Decision: Only invited users may enroll in Clio. Public self-enrollment and company-domain enrollment alone do not grant access.
Rationale: The user selected invitation-only enrollment for this internal application; no additional rationale was supplied.
Consequences and dependencies: The eventual authentication setup must enforce invitation-only enrollment. Sign-in methods remain open under D02; invitation/access-management authority remains open under D03. No invitation mechanism or UI is chosen yet.
Implementation: Not started; documentation only.

### D04 - Clerk session bearer-token integration

Status: Decided
Date: 2026-12-15
Source: User-supplied backend integration guidance and explicit request to implement Clerk login.
Decision: Use `@clerk/react`, ClerkProvider, and Clerk SignIn. Obtain a session token with `useAuth().getToken()` for each protected API request and send `Authorization: Bearer <token>`. FastAPI validates it and returns 401 on authentication failure. Use the publishable key from the same Clerk application as the backend. Check connectivity through GET /auth/me.
Rationale: Matches the integration contract supplied by the backend.
Consequences and dependencies: Axios provides transport and TanStack Query owns the connection query, following the confirmed stack. The backend now publishes `{user_id: string}` and configures CORS independently from Clerk's token-origin check. CORS defaults to the same validated origins; `CORS_ALLOWED_ORIGINS` can override it. Local Vite is pinned to `http://127.0.0.1:5173`. Enabled sign-in methods, production origins, and roles remain open; no external Clerk configuration has been performed.
Implementation: Frontend login and the backend response model are implemented. The frontend validates the identity response before reporting a connection. Existing environment configurations point to the same Clerk instance. Build, lint, seven frontend tests, fourteen backend tests, live preflight/401 checks, and browser login rendering passed. A real invited-account sign-in remains to be verified. See `authentication-setup.md`.
Integration update source (2026-12-15): User requested fixing CORS and making FE/BE work together with Clerk login and `/auth/me`; the response shape was verified against the backend implementation. This update implements that integration and does not settle invitation administration or authorization roles.
Local-origin follow-up (2026-12-15): The user reported OPTIONS 400s when running the combined `npm run dev`. The running backend accepted `127.0.0.1:5173` but rejected `localhost:5173`. The existing backend environment and example now explicitly list both for CORS and Clerk token validation. Both pass live preflight and isolated signed-token tests; production origins remain open.

Append future records using this structure:

```text
### Dxx — Decision title
Status: Decided / Proposed / Deferred
Date: YYYY-MM-DD
Source: Explicit user choice or identified backend agreement
Decision/proposal:
Rationale:
Consequences and dependencies:
Revisit trigger (if deferred):
Implementation: Not started / link to implementation tracking
```

## Current discussion

### Recording transcription foundation (2026-12-16)

User approved automatic transcription after Saved with a separate local worker,
chunk-scoped speakers/timestamps, Recent Uploads progress/view/download/retry,
any-authenticated transcript reads and uploader-only mutations. Older Saved
videos require explicit start. UI and backend foundation are implemented; MAI
adapter awaits verified provider/endpoint details and processing stays disabled.
See [transcription](transcription.md). MoM generation and publishing remain later.

### Personal recent uploads (2026-12-15)

Source: explicit user choices and request to implement the history plan. Personal
history is implemented under D13: expandable submission rows, metadata, downloads,
all statuses, and 25-entry pages. D14 is resolved only for frontend download
availability: stored files from Saved submissions. Existing broader backend read
permissions are preserved, not newly approved as a sharing policy. See
`recent-uploads.md` for contracts and verification limits.

### Upload implementation (2026-12-15)

Source: the user's request to implement the approved frontend upload plan against
the existing backend endpoints. D05-D11 now have a frontend implementation using
the existing backend contract: declare all files together; direct signed B2
multipart uploads; runtime `/upload-policy` limits; required title for both types;
required video date; optional descriptions/document date; backend-confirmed Saved
receipt. The plan's defaults were accepted by the implementation request: two home
cards opening inline forms, multiple videos per group, all selection before start,
and in-memory retries without cross-reload recovery. See `uploads.md` for details.
This records current integration, not new infrastructure or authorization policy.
Live authentication and storage verification remain open. D12-D16 remain future scope.

The user requested the CORS and `/auth/me` integration fix. Local CORS, the typed identity contract, and login rendering are verified. Next live check: an invited user signs in and sees the home-page API connection succeed. D02's enabled methods and D03's access-management authority remain open.
