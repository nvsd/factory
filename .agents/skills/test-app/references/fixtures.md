# Choose isolated state

Use the application's own fixture interface or normal user actions where possible. Confirm the service and datastore are disposable before adding records. Use recognizable fictional content and a unique identifier. Preserve a way to identify and remove exactly what this session created.

For sign-in, use the project's documented test account or local authentication flow. Store the method here without secret values. If no supported test identity exists, identify which part of the flow remains unverified.

For AI rendering, use local replay when available. For account isolation use distinct actors with independent storage. For persistence, read through a fresh client. Document each simulated boundary.
