# Clerk and FastAPI setup

## Local configuration

1. Use the **same Clerk application** as FastAPI. Copy `.env.example` to `.env.local` and fill in `VITE_CLERK_PUBLISHABLE_KEY` with its publishable key. Never put a Clerk secret key in the frontend.
2. Set `VITE_API_BASE_URL` to the FastAPI origin (default: `http://localhost:8000`). The current endpoint is `GET /auth/me`; include any API prefix in the base URL if needed.
3. In that Clerk application's Dashboard, select **Invite-only** access mode. Enable the company's chosen sign-in methods. Those methods remain a product decision; the frontend uses the configured Clerk UI.
4. Configure Clerk's application Home URL to your frontend origin, sign-in URL to `/login`, and successful sign-in/sign-up destinations to `/`. Keep the Clerk Account Portal available for invitation acceptance; this frontend does not define a custom sign-up route. Do not send invitations as part of code setup.
5. Configure FastAPI CORS to allow the actual frontend origin, the `Authorization` header, and required methods/preflight requests. Configure Clerk authorized parties separately. It does not replace CORS.
6. Start FastAPI and run `npm run dev`. Use Vite's printed origin for CORS and Clerk configuration. Restart Vite after changing environment values.

`.env.local` is ignored by the existing `*.local` gitignore rule. Vite environment values are public browser configuration. No actual Clerk key or external Dashboard change is supplied by this implementation.

## Implemented flow

- `/login` displays Clerk's `SignIn` UI with hash routing for its internal steps, preserving TanStack Router's ownership of application routes.
- The root route waits for Clerk's session loading. Signed-out visitors are redirected to `/login`; signed-in visitors to `/login` are redirected home. Future routes under this root are protected by default.
- The provider forces successful sign-in/sign-up redirects to `/` and sign-out to `/login`.
- The home page requests `/auth/me` through TanStack Query and a shared Axios-client factory. Every request awaits `useAuth().getToken()` and sets `Authorization: Bearer <token>`. A missing token prevents the request. Tokens are not manually persisted or logged.
- The query cache is replaced when the Clerk session changes. Connection checks do not retry automatically. The home page distinguishes an API-rejected session, forbidden access, and connection failure and offers an explicit retry.
- The `/auth/me` response body remains `unknown` until the backend supplies its schema. No user fields or authorization roles are assumed.
- Missing configuration, loading, slow loading, and rendering failures have visible feedback. Clerk renders sign-in form errors itself. Account controls provide sign-out.

## Verification

Run `npm run build`, `npm run lint`, and `npm test` (Node 24). Tests cover fresh bearer tokens, missing/failed token retrieval, and 401 responses without retries.

With real configuration, verify signed-out redirects, the invitation acceptance flow, sign-in returning home, a successful `/auth/me` request, 401/403 handling, API downtime, sign-out, and signing into a different account without cached data from the first account. Check that an uninvited account cannot enroll. These live checks require the Clerk application and running FastAPI; unit tests do not establish them.

### Implementation verification (2026-12-15)

- Production build, lint, and all four API-client tests passed.
- The supplied Clerk publishable key is configured in ignored `.env.local`; `/login` responds with HTTP 200 from the local Vite server.
- FastAPI connection attempts to `localhost:8000` were refused on both IPv4 and IPv6. Backend availability and CORS could not be verified.
- The browser automation host was unavailable. Sign-in rendering, invitation acceptance, and end-to-end authenticated requests remain unverified.

## References

- [Clerk React setup](https://clerk.com/docs/react/getting-started/quickstart)
- [Clerk SignIn component](https://clerk.com/docs/react/reference/components/authentication/sign-in)
- [Authenticated requests](https://clerk.com/docs/guides/development/making-requests)
- [Invite-only access mode](https://clerk.com/docs/guides/secure/restricting-access)
