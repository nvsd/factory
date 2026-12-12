# Follow one operation

For a visible action that appears to succeed, inspect dispatch, acknowledgement, durable result and readback. Find the earliest boundary where the expected identifier, revision or state differs.

- No dispatch. Check which element received input, current selection and whether the handler was attached after the final mount.
- Dispatch without acceptance. Inspect authorization, validation and route selection. Reproduce with the same actor and payload in disposable state.
- Acceptance without completion. Find the job or process. Check cancellation, worker readiness, queue ownership and the last durable event.
- Commit without visibility. Compare the authoritative read with the projection, subscription cursor and rendered selection. Try a new session before clearing caches.
- Duplicate effect. Compare operation identity across retries. Distinguish repeated delivery from repeated application before changing retry policy.

Use narrow temporary instrumentation when existing observations cannot distinguish causes. Remove it afterward. Avoid dumping complete request bodies or customer records.
