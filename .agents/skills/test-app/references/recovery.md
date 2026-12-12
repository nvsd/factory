# Recover a development session

| Symptom | First check | Recovery |
| --- | --- | --- |
| Address already in use | Identify the owning project and active process | Reuse a matching instance or select another supported port. Preserve unrelated processes. |
| Client opens the wrong project | Compare the launch output, origin, active profile and backend | Open an isolated context against the right instance. |
| Login redirects repeatedly | Check local identity, expiry and callback origin | Renew the disposable session through the supported login flow. |
| UI is empty | Distinguish failed requests, an unseeded account and stale cached data | Inspect the first failed request or create fictional data normally. |
| Browser control fails | Check tab attachment and actual browser availability | Reattach or open a fresh test tab before restarting the service. |
| Installed build seems stale | Verify the running revision and loaded assets | Rebuild only the affected target and reproduce with the same input. |

If the environment cannot start, report the failed boundary. Continue any independent checks and keep their scope clear.
