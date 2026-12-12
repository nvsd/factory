# Generate useful failures

Choose an invariant that survives a family of inputs. For instance, redelivering an accepted operation must preserve every later accepted edit.

Generate actions and delivery schedules with fast-check. Compare with an independent model such as a list of accepted edits. Include ordinary cases, duplicates, stale versions and altered payloads. Recreate state for each run so shrinking is deterministic.

On failure, save the seed, path, original generator version and smallest failing sequence. Replay before changing the generator. With Factory's shared-state example installed, run `bun test ./model.test.ts` inside its directory with FC_SEED and FC_PATH set to the reported values. These environment names belong to that example.

Keep the minimized case if it protects an important gap. Check that a broken implementation fails for the expected reason.
