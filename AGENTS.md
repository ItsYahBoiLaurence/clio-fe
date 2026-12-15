# Clio frontend guidance

For shared product context and work across both apps, read
[the workspace guidance](../AGENTS.md) once per task when available, then follow
the frontend-specific instructions below. Paths in that guide are relative to
the parent `clio` directory. If the parent guide or sibling backend is unavailable,
request the missing context/access when the task requires it.

## How to use this file

This file guides future frontend development. Keep repository facts, confirmed requirements, recommended practices, and unresolved decisions distinct. Recommendations are proposals, not settled product requirements. Do not silently turn an open decision into an implementation contract.

Inspect the current repository and applicable instructions before making changes. Read `docs/architecture-decisions.md` if available. It was absent when this file was created. Record architectural decisions there when making them, distinguishing explicit user choices from proposals and documenting which open questions they resolve.

The task that introduced this file was documentation only. A subsequent user request authorized Clerk login setup and the frontend-to-FastAPI bearer-token integration; see `docs/authentication-setup.md`.

## Repository facts

- This is an existing npm-based Vite + React + TypeScript application. Preserve dependency versions, `package-lock.json`, and current configuration; do not scaffold a replacement or introduce another framework.
- `package.json` currently declares React `^19.3.1`, Vite `^8.4.3`, TypeScript `~6.0.3`, TanStack React Router `^1.171.0`, and Tailwind CSS `^4.3.5`. Consult the manifest and lockfile for current declared and resolved versions rather than treating this snapshot as an upgrade instruction.
- Clerk, Axios, and TanStack Query are installed. ClerkProvider and the `/login` page provide session handling; Axios obtains a current Clerk token per protected API request; TanStack Query manages the `/auth/me` connection check. Live sign-in requires the existing Clerk application's publishable key and Dashboard configuration; do not claim live integration was verified without those.
- `src/main.tsx` creates the router and Clerk provider. File-based routes live in `src/routes`; the root uses `AuthenticatedLayout` to protect all routes except `/login`. Home displays an authenticated `/auth/me` connection check. No upload screens are implemented yet.
- The TanStack Router Vite plugin generates `src/routeTree.gen.ts`. Do not edit that generated file manually; follow the existing route-generation convention.
- Reusable UI belongs with the existing `src/components/ui` components; utilities currently live in `src/lib`. Follow the repository's conventions as they develop rather than imposing an unrelated directory structure.
- shadcn/ui is configured with the `base-sera` style, `mist` base color, Base UI primitives, Lucide icons, and CSS variables. `src/index.css` holds the existing light/dark design tokens and Inter font setup. Preserve these conventions.
- `components.json` declares `@/` aliases, and the root TypeScript configuration maps `@/*` to `src/*`. The current Vite configuration has no matching runtime alias configuration. Do not assume an alias works throughout the toolchain without checking; existing route imports are relative.
- Available commands are `npm run dev`, `npm run build` (TypeScript build followed by Vite build), `npm run lint`, `npm test`, and `npm run preview`. API-client tests use Node 24's native TypeScript support and test runner; no additional test library is installed.
- Local Vite development uses `http://127.0.0.1:5173` with `strictPort` enabled to keep the origin aligned with Clerk and backend CORS. The local backend environment and example explicitly allow both that origin and `http://localhost:5173` for CORS and Clerk tokens. A busy port fails instead of silently changing the token's origin. From the parent workspace, `npm run dev` starts both apps.
- No pre-existing `AGENTS.md` or architecture decision log was found during the initial inspection. The README still contains Vite template guidance; it does not define Clio's product requirements.

## Confirmed requirements

### Product and MVP

Clio serves internal company users. It collects documents and meeting recordings and eventually generates minutes of meeting (MoM), decisions, action items, and references to original media. The backend uses FastAPI with Python.

The immediate MVP receives and stores submissions. Parsing, transcription, AI generation, and external publishing come later. Keep UI claims aligned with capabilities actually implemented by the backend.

### Technology responsibilities

| Technology | Responsibility |
| --- | --- |
| Vite, React, TypeScript | Existing frontend build and application foundation |
| TanStack Router | Application routing and navigation |
| Clerk | Authentication and session state |
| Axios | HTTP transport to FastAPI |
| TanStack Query | Backend data, request lifecycle, caching, queries, and mutations |
| shadcn/ui | Reusable interface components |
| Local React state | Temporary form values and selected files |

### Authentication and navigation

- Users authenticate before accessing the application.
- Enrollment is invitation only, as explicitly chosen by the user. Public self-enrollment or company-domain membership alone must not grant access. The sign-in method, invitation mechanism, and authority to issue invitations remain undecided; see D01-D03 in `docs/architecture-decisions.md`.
- Redirect users to the home page after successful authentication.
- Protect home and upload routes using existing TanStack Router conventions and Clerk session state.
- Account for authentication-loading and authentication-error states.
- Protected API requests await Clerk's `useAuth().getToken()` and send `Authorization: Bearer <token>`. FastAPI verifies the token and returns `401` for rejected authentication. Use the same Clerk application on both sides; keep its secret key in the backend. FastAPI now configures CORS separately from Clerk authorized-party validation. `GET /auth/me` returns `{user_id: string}`; `src/lib/current-user.ts` validates a nonempty ID before the connection query succeeds. See the backend authentication guide for `CORS_ALLOWED_ORIGINS` and allowed methods/headers.
- The home page has two primary choices: **Upload documents** and **Upload a video**.
- Fathom is a backend ingestion source; do not infer a third home-page upload choice.

### Document submission

The document form contains a required title, optional brief description, optional date captured, and multiple file attachments.

- Users can add files successively. After adding or uploading a file, its filename remains visible and the selection control is available for another file.
- Adding another file preserves previously added files and metadata.
- All files submitted together belong to one submission and contribute to one combined generated result eventually.
- Clearly distinguish selected files, uploads in progress, completed uploads, and failed uploads.
- Displaying a filename does not mean the backend has received the file. Represent selection separately from confirmed upload completion.
- The upload protocol remains open. Do not assume individual uploads before final submission or one combined multipart request.

### Video submission

Video upload is the second home-page entry point. The original video must eventually be retained in S3 or an alternative storage bucket. Audio is the priority for MoM generation, and the generated document must reference the stored recording.

Detailed video UX and upload contracts remain unresolved below. Reusing document metadata or adding a processing-status screen are proposals.

### Backend integration and truthful status

- There are three logical ingestion entry points: documents, uploaded videos, and Fathom recordings. These are capabilities, not agreed endpoint paths.
- Uploaded videos and Fathom recordings eventually share a video-processing engine.
- Keep integration boundaries clear and label provisional contracts. Exact endpoints, payloads, responses, sequencing, and processing-status contracts are undecided.
- Use actual request progress and backend responses. Do not simulate processing or claim MoM generation succeeded when only ingestion has completed.
- Avoid automatically retrying upload submissions in ways that could create duplicate records. Distinguish explicit retry interactions from automatic request retries.

### Eventual capabilities

The eventual workflow generates MoM, decisions, action items, and recording references; saves documents to an AI-selected Google Drive folder; and shares minutes and action items in Slack. These are future capabilities, not implemented ingestion-MVP behavior.

Review/editing before publishing versus automatic publishing remains undecided. Submission history, detailed results screens, processing updates, and recording-access permissions are not yet confirmed frontend requirements.

## Recommended implementation practices

- Use a shared Axios client with a configurable API base URL. Integrate authenticated requests with the current Clerk session according to the backend's agreed authentication contract; do not invent a token or cookie contract.
- Keep HTTP calls and TanStack Query query/mutation logic separate from presentation components. Preserve typing across forms, API models, and query hooks, and follow existing project conventions when adding modules.
- Use accessible, responsive components and existing design tokens. Provide clear labels, keyboard interaction, focus behavior, and understandable feedback for authentication and upload states.
- Recommend useful validation, actual upload progress where available, file removal, and explicit retry interactions. Supported formats, file sizes, and file-count limits must come from the backend contract rather than invented frontend restrictions.
- Do not present transport progress as downstream processing progress. Mark an upload complete only according to the agreed backend response contract.
- Keep backend credentials and storage secrets out of browser code. Browser configuration must contain only values suitable for public exposure.
- Add meaningful tests when implementing important behavior. Cover protected navigation and authentication states; successive file additions preserving metadata and filenames; distinct upload states; failed uploads and explicit retries; and truthful ingestion outcomes as those features are introduced.
- Use the existing build and lint commands for relevant code changes. If a test runner becomes necessary, establish one for an identified testing need; do not claim an unavailable test command was run.
- Do not add form libraries, validation libraries, or global state libraries without an identified need. Preserve installed versions and configuration unless a task requires a deliberate change.

## Unresolved decisions

Resolve these with product/backend evidence when a task depends on them; unrelated work need not wait for all decisions. Label any interim proposal explicitly.

| Area | Still open |
| --- | --- |
| Authentication | Enabled sign-in methods, invitation/access-management authority, authorization roles, and deployment origin configuration; invitation-only enrollment and Clerk bearer-token transport are confirmed |
| API contracts | Exact endpoint paths, payloads, responses, upload sequencing, and processing-status contracts |
| Document uploads | Individual preliminary uploads versus one multipart submission; supported formats, size limits, and file-count limits |
| Video UX | Metadata fields, number of attachments, maximum size and duration, and whether users can leave and return during processing |
| Video transport/storage | Uploading through FastAPI versus directly to storage, and the eventual storage choice |
| Proposed screens/forms | Reusing document metadata for video and adding a processing-status screen |
| Publishing | Review/editing before publishing versus automatic publishing |
| Additional frontend scope | Submission history, detailed results screens, processing updates, and recording-access permissions |

Do not invent endpoint names, upload restrictions, authorization rules, or extra screens to close these gaps. Record resolved decisions with their source and update this guidance when confirmed requirements change.
