# Clerk and FastAPI setup

## Local configuration

1. Use the **same Clerk application** as FastAPI. For new setup, copy `.env.example` to `.env.local` and fill in `VITE_CLERK_PUBLISHABLE_KEY` with its publishable key. Vite also loads `.env`; keep an existing configuration there rather than creating conflicting duplicate values. Never put a Clerk secret key in the frontend.
2. Set `VITE_API_BASE_URL` to the FastAPI origin (default: `http://localhost:8000`). The current endpoint is `GET /auth/me`; include any API prefix in the base URL if needed.
3. In that Clerk application's Dashboard, select **Invite-only** access mode. Enable the company's chosen sign-in methods. Those methods remain a product decision; the frontend uses the configured Clerk UI.
4. Configure Clerk's application Home URL to your frontend origin, sign-in URL to `/login`, and successful sign-in/sign-up destinations to `/`. Keep the Clerk Account Portal available for invitation acceptance; this frontend does not define a custom sign-up route. Do not send invitations as part of code setup.
5. Set backend `CLERK_AUTHORIZED_PARTIES` to `["http://127.0.0.1:5173","http://localhost:5173"]` to support both local addresses. Backend CORS defaults to that validated origin list; optionally set `CORS_ALLOWED_ORIGINS` separately and include both there too. The middleware allows GET and Authorization/Content-Type headers, handles OPTIONS preflight, and disables cookie credentials. Token origin validation and CORS remain separate checks.
6. Run `npm run dev` from the parent `clio` workspace to start both apps, or start FastAPI separately and run `npm run dev` inside `clio-fe`. Open **http://127.0.0.1:5173/** or **http://localhost:5173/**. Vite pins port 5173 and fails if it is busy. These are distinct browser origins, explicitly listed in the local backend configuration. Other origins need matching configuration. Restart the relevant server after environment changes.

`.env.local` is ignored by the existing `*.local` gitignore rule. Vite environment values are public browser configuration. No actual Clerk key or external Dashboard change is supplied by this implementation.

## Implemented flow

- `/login` displays Clerk's `SignIn` UI with hash routing for its internal steps, preserving TanStack Router's ownership of application routes.
- The root route waits for Clerk's session loading. Signed-out visitors are redirected to `/login`; signed-in visitors to `/login` are redirected home. Future routes under this root are protected by default.
- The provider forces successful sign-in/sign-up redirects to `/` and sign-out to `/login`.
- The home page requests `/auth/me` through TanStack Query and a shared Axios-client factory. Every request awaits `useAuth().getToken()` and sets `Authorization: Bearer <token>`. A missing token prevents the request. Tokens are not manually persisted or logged.
- The query cache is replaced when the Clerk session changes. Connection checks do not retry automatically. The home page distinguishes an API-rejected session, forbidden access, and connection failure and offers an explicit retry.
- `/auth/me` returns `{ "user_id": "<Clerk user ID>" }`. `src/lib/current-user.ts` validates a nonempty string and returns a typed identity; malformed 200 responses produce a connection error. The backend publishes `CurrentUserResponse` in OpenAPI. This identity does not grant application roles or resource permissions.
- Missing configuration, loading, slow loading, and rendering failures have visible feedback. Clerk renders sign-in form errors itself. Account controls provide sign-out.

## Verification

Run `npm run build`, `npm run lint`, and `npm test` (Node 24). Tests cover fresh bearer tokens, missing/failed token retrieval, 401 responses without retries, the `/auth/me` identity contract, cancellation-signal forwarding, malformed responses, and authentication-service failures.

With real configuration, verify signed-out redirects, the invitation acceptance flow, sign-in returning home, a successful `/auth/me` request, 401/403 handling, API downtime, sign-out, and signing into a different account without cached data from the first account. Check that an uninvited account cannot enroll. These live checks require the Clerk application and running FastAPI; unit tests do not establish them.

### Implementation verification (2026-12-15)

- Production build, lint, seven frontend tests, and fourteen backend tests passed after the CORS integration fixes. The latest backend regression verifies both local addresses through preflight and signed-token authentication.
- Existing frontend `.env` and backend `.env` configurations point to the same Clerk instance. No secret values or Dashboard settings were changed.
- Live `/health` returned 200; OPTIONS preflight from both `localhost:5173` and `127.0.0.1:5173` returned 200; unauthenticated `/auth/me` returned 401 with the matching CORS header for each. An untrusted-origin preflight returned 400 without an allowed-origin header. A reported localhost preflight failure was reproduced and fixed by adding the missing origin to the existing backend environment.
- In the browser, signed-out home navigation redirected to `/login` and Clerk rendered its Google and email/username sign-in controls. An invited account must still complete real sign-in to verify the authenticated home-page request. Invitation acceptance and sign-out/account-switching smoke tests remain unverified.

## References

- [Clerk React setup](https://clerk.com/docs/react/getting-started/quickstart)
- [Clerk SignIn component](https://clerk.com/docs/react/reference/components/authentication/sign-in)
- [Authenticated requests](https://clerk.com/docs/guides/development/making-requests)
- [Invite-only access mode](https://clerk.com/docs/guides/secure/restricting-access)
