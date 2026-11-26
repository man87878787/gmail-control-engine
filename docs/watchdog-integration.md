# Watchdog integration (review branch)

This is a local, single-recipient adapter. It uses the existing Gmail Control Engine queue and does not access the router or modify its settings. It never includes device names, addresses, router credentials or other device identifiers in emails.

## Five new capabilities

1. Aggregate arrival event validation, with a 10-minute observation freshness limit.
2. Explicit authorized Gmail profile, with the recipient restricted to that profile's authenticated email.
3. Validation-only default; the create-job endpoint is never called in this mode.
4. Stable event UUID-based job keys, using the existing engine's idempotent queue.
5. Account/system readiness checks and bounded, non-redirecting loopback API requests.

The explicit --send flag enables queueing a single self-addressed notification only when the selected profile and engine are already running. This adapter never resumes accounts, campaigns or the global queue. "queued" is not confirmation of delivery.

## Local setup and test

Use Node 24+, install dependencies and run npm run check and npm test. Start your authorized engine separately. Select your own configured profile. Do not resume unrelated queued jobs merely to test Watchdog.

Example aggregate event file (replace the timestamp with current UTC ISO format, and generate a fresh UUID for a genuine observation):
```json
{"eventId":"12345678-1234-1234-1234-123456789012","observedAt":"2026-11-26T15:00:00.000Z","newCount":1,"returnCount":0,"activeCount":10}
```

Validate without sending:
```powershell
npm.cmd run watchdog-alert -- personal C:\path\to\event.json
```

Only after you verify the intended account and opt in, add --send for a genuine event. The default without that flag creates no job. The CLI reads the existing agent key from the engine's local data directory, not from the command line or event file.

## Watchdog handoff contract

The existing Windows monitor can use the adapter at its successful observation boundary: when continuity is valid and either the new or returning address count is nonzero, produce one event containing only those two counts, the total connected address count, a UTC timestamp and an observation UUID. Do not submit baseline or post-gap observations. Keep the same event UUID and payload if retrying. Do not retry an expired observation. Run the CLI outside the UI thread, and surface validated/queued/error states separately from delivered.

This branch does not modify an installed Watchdog instance. Live hookup and end-to-end delivery must be tested on the owner's computer. Do not store runtime tokens or event files in Git.
