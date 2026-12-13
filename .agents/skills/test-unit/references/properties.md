# Generate useful failures

Choose an invariant that survives a family of inputs. For instance, redelivering an accepted operation must preserve every later accepted edit.

Generate actions and delivery schedules with fast-check. Compare with an independent model such as a list of accepted edits. Include ordinary cases, duplicates, stale versions and altered payloads. Recreate state for each run so shrinking is deterministic.

On failure, save the seed, path, original generator version and smallest failing sequence. Replay with the reported seed and path before changing the generator.

Keep the minimized case if it protects an important gap. Check that a broken implementation fails for the expected reason.
