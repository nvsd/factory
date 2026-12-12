# Diagnose a flaky test

Run the file alone and beside its likely predecessor. Compare cold and warm runs. If isolation changes the result, inspect module caches, environment variables, global spies, installed clocks and shared fixtures. Restore the changed value, including whether an environment variable originally existed.

Create a separate temporary directory and database for each independent actor group. Bind a free port through the server and read its assigned address. Avoid looking up an available port and binding it later.

Register finalizers at acquisition. Stop writers, await children, close connections and then remove temporary data. On Windows an open handle can keep a file locked. On failure, keep the first error and include cleanup failures separately.

If CI alone fails, reproduce the concurrency and workload before changing timeouts. Capture the smallest failing order. For a performance symptom such as repeated database reads, count operations on fixed inputs before relying on elapsed time.
