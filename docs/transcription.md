# Video transcripts in Recent Uploads

Compose update (2026-12-16): local automatic transcription is now enabled for
upcoming uploads. The backend runs FastAPI, Redis and Celery with PostgreSQL
checkpoint recovery; existing Saved dummy submissions are not backfilled.
Start both apps using the workspace `npm run dev`. See backend docs/docker.md.
The earlier disabled-default notes below still apply to the example environment.

Implemented 2026-12-16. Expanding a Saved video submission loads the authenticated
processing endpoint. Active work polls every five seconds; upload receipt and
transcription status remain separate. Status shows actual stage and completed
chunks, without a simulated percentage.

The uploader may explicitly start older Saved videos or retry Failed work when
processing is enabled. Any authenticated reader with submission access may view
Ready transcripts and request fresh 300-second TXT/JSON download links. The
personal history list remains personal. The viewer treats transcript text as text,
shows original-video timestamps, and explains chunk-scoped speaker labels.
Queries include Clerk user/session identifiers; state is scoped to the session.

Transcription defaults to disabled, with an explanatory message. The OpenRouter
MAI adapter and FFmpeg/ffprobe are now installed; real short synthetic English
transcription passed. Representative Filipino quality and authenticated browser
verification remain pending. No MoM or Drive success is claimed. See
[backend setup and contract](../../clio-be/docs/transcription.md).

Validation: frontend build, lint and existing client tests pass. Authenticated
browser transcript interaction and a real provider-backed flow remain unverified.
