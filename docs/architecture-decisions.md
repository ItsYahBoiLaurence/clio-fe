# Clio decision backlog and architecture decisions

Created: 2026-12-15. Source: the frontend requirements captured in `../AGENTS.md` and the request to work through decisions one at a time.

D01's enrollment policy and D04's authentication transport are **Decided**; the remaining tasks are **Open**. Their order is a proposed discussion sequence, not a confirmed implementation schedule. Confirmed requirements remain in `../AGENTS.md`; this backlog does not authorize additional features or settle backend contracts.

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
| D05 | Open | Choose the document upload protocol | Agree whether files upload individually before final submission or together in one multipart request; define how they become one submission and how interrupted or partial uploads are handled. |
| D06 | Open | Finalize the document ingestion API | Agree endpoint, title/description/capture-date representation, attachment fields, responses and errors, completion semantics, and duplicate-safe retry behavior. Depends on D05; retain the confirmed required title and optional description/date. |
| D07 | Open | Confirm document validation limits | Obtain backend-supported formats, per-file/total size limits, attachment-count requirements and limits, and validation/error rules. No frontend-only limits are established here. |
| D08 | Open | Define the document submission outcome | Choose the UI after backend-confirmed ingestion and explicit failure/retry interactions. Establish whether anything beyond a receipt is needed; do not imply generation or create a results/history requirement. Depends on D05-D07. |
| D09 | Open | Choose video storage and upload transport | Agree storage provider, FastAPI versus direct-to-storage upload, backend ownership/finalization, and retention requirements. Original recording retention and eventual generated-document references are already confirmed goals. |
| D10 | Open | Define video form and limits | Choose metadata fields, attachment count, supported formats, maximum size/duration, and backend validation. Reusing document metadata remains a proposal. Depends on D09 and backend capabilities. |
| D11 | Open | Finalize the video ingestion API and MVP outcome | Agree endpoint, payloads, responses/errors, progress/completion semantics, and duplicate-safe retries. Decide whether users can leave and return, and whether a processing-status screen belongs in the MVP. Depends on D09-D10. |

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

The user requested the CORS and `/auth/me` integration fix. Local CORS, the typed identity contract, and login rendering are verified. Next live check: an invited user signs in and sees the home-page API connection succeed. D02's enabled methods and D03's access-management authority remain open.
