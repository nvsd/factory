# Factory

Start an idea with a user, a visible outcome and a way to prove it worked. Pick libraries when the first workflow needs them.

## Start here

**[Copy the setup prompt](SETUP.md)** into your first session. It establishes the ground rules and produces PROJECT.md and FEATURES.md. Supply a one-line idea and any relevant references. The agent documents only the outcomes and features people experience.

To create the blank product brief manually, install [Bun](https://bun.sh) and run the following in a fresh copy of Factory.

```sh
bun install --frozen-lockfile
bun run start --name "Field Notes"
bun run verify
```

Keep prior products separate and read-only. A rebuild starts with the same blank brief as a new idea. The planner refuses to overwrite an existing PROJECT.md.

## After discovery

Use the [selection guide](STACK.md) once you know what the first demo must prove. List profiles or compare a combination without writing technical recommendations into the product brief.

```sh
bun run profiles
bun run profiles --profile web,api,shared
```

## Working agreement

| Decision | Start here |
| --- | --- |
| What should survive a change of stack? | [Principles](PRINCIPLES.md) |
| What exactly will a user do? | [Product](PRODUCT.md) · [Interaction design](UX.md) |
| Which library fits this situation? | [Stack](STACK.md) · [Profiles](profiles.json) |
| Who owns the data and what can fail? | [Engineering](ENGINEERING.md) · [Executable example](example/GUIDE.md) |
| Who pays and when do we stop? | [Business](BUSINESS.md) |
| What ships first? | [Roadmap](ROADMAP.md) |
| How should an agent start and leave the work? | [Agent instructions](AGENTS.md) · [Handoff](HANDOFF.md) |

[Verification](VERIFICATION.md) covers the planner, architecture, generated schedules, recovery, mutations, performance and two browser clients. Run `bun install --frozen-lockfile` before the first check. Product releases require separate evidence.
