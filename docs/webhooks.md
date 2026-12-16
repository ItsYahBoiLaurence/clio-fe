# Webhook management

## Transcript read keys

Active subscriptions now offer Generate/Rotate/Revoke read key controls. These
credentials are separate from webhook signing secrets and read only transcripts
assigned to the subscription's events. Rotation/revocation require confirmation;
disabling the subscription revokes read access. Generate a new key after
reactivation. Copy the key once; lost keys require rotation. Plaintext stays in
transient component state outside caches/storage. Issued download links can remain
valid for five minutes after revocation. See the
[integration read API](../../clio-be/docs/integration-transcripts.md).

The protected `/webhooks` route is available from the shared workspace navigation.
It shows only subscriptions owned by the current Clerk user; each active
subscription receives matching events across Clio, regardless of uploader.

Use New subscription to choose a server-supported event and enter an allowed
HTTPS callback URL. Registration checks syntax and the allowlist without resolving
DNS or contacting the receiver. A future hostname can be saved before DNS is ready;
saving does not verify receiver availability. Every delivery checks public DNS
before connecting. DNS failures retry under the existing attempt limit and appear
in delivery history as "Callback hostname could not be resolved". Registration
requires existing backend activation and configuration; the screen explains when
webhooks are disabled and cannot enable them or change the hostname allowlist.

After creation or reactivation, save the one-time signing secret on the receiver.
Reveal/Copy and manual selection are available. Done or leaving the page discards
the secret. It is excluded from TanStack query/mutation caches and browser storage.
Duplicate registration returns the existing subscription without its secret.
If a response or secret was lost, refresh, disable and reactivate the subscription
to get a replacement. Reactivation rotates the secret and does not resume cancelled
deliveries. To change URL, create a replacement then disable the previous endpoint.

Disabling requires confirmation and cancels outstanding deliveries; an HTTP
request already in progress may still arrive. The delivery panel shows event time,
transcript/event IDs, status, attempts, HTTP status, sanitized error, and scheduled
retry time for Pending work. Delivered means accepted by the callback, not completed
downstream processing. Only Failed deliveries on active subscriptions can be retried.

Both lists have 25-row pages. Delivery data loads only for the expanded subscription
and polls every five seconds while visible Pending/Sending entries exist. Refresh
and focus also retrieve current data. Mutations are never automatically retried.
The authenticated layout remounts state/query caches on session change.

Backend additions: authenticated `/webhooks/options` returns enabled/event_types/
allowed_hosts even while disabled; lists include has_more, and deliveries include
the original event envelope. CORS now permits DELETE. See the
[backend contract](../../clio-be/docs/webhooks.md).

Validation: frontend build, lint and Node contract tests plus backend unittest
checks. Real invited-user browser operations remain an integration smoke check.
No Zeto code, test-event sender, in-place editing or global administrator UI is included.
