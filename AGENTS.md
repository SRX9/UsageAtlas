# Repository guidelines

## Coding approach

- Do not preserve backward compatibility.
- Choose the simplest implementation that fully meets the current requirements.
- Prefer established, well-maintained libraries over custom implementations when possible.

## Saving compute

- Search with `git grep` and list files with `git ls-files`. Do not run `grep -r`, `find`, or `du` from a folder that
  contains `node_modules`: they read every package from disk, and `| grep -v node_modules` only hides the output.
  To include files that are not committed yet, use `git grep --untracked`.
- While editing, run only the tests for the files you changed: `bunx vitest run <file>` in the app's folder. Run the
  full suite once, when the change is finished.
- Run lint, type checks, and builds through the package scripts. They reuse earlier results; `bunx tsc`,
  `bunx eslint`, and `turbo --force` start over.
- Run builds, full test suites, and type checks one after another, not at the same time. If a test times out while
  something else is running, run that test alone before treating it as a failure.
- Start long commands in the background and wait for them to finish. Do not poll with `sleep` loops.
