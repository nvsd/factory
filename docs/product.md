# Define the first useful moment

Fill in PROJECT.md in plain language. Use one real situation.

- **Person** — Who has the problem today? What do they do instead?
- **Trigger** — What happened immediately before they opened the product?
- **Action** — What can they accomplish in their first minute?
- **Result** — What can they see, use or share when they return?
- **Difference** — What should be surprisingly easy here? Which alternatives already do the basics well?
- **Boundary** — Who can see the result? Who can change it? What must remain private?
- **Evidence** — What behavior would justify building the next feature?

For example, a volunteer has five conflicting event dates. They open one proposal, change the date and see whose confirmation is missing. A second volunteer can recover an outdated edit. Measure time to a confirmed date and repeated requests for clarification.

Design the experience before choosing the data model. One primary place per activity. Reveal secondary tools when the user needs them.

## Feature inventory

When scope is hard to hold in the [brief](../SETUP.md), group features by outcome in FEATURES.md. Here's one possible format.

| ID | User action | Visible success | Failure and recovery | Evidence and source | Scope |
| --- | --- | --- | --- | --- | --- |
| F-01 | Choose a new event date | Both volunteers see the confirmed date | If someone else already changed it, keep the suggested date for review | Proposed example | Now |

Replace the example with project evidence. A prior feature can be observed and still be out of scope. Never use a reference's internal design as evidence that a feature belongs in the product.

## Milestones by observable outcome

| Stage | Deliver | Exit test |
| --- | --- | --- |
| 0 · Understand | One person, one workaround and a rough interaction | A target user recognizes the problem and can predict the next action. |
| 1 · Prove | One usable end-to-end flow with the distinctive idea and essential basics | A user succeeds without coaching, returns to saved work and recovers from one failure. |
| 2 · Repeat | The missing step that prevents repeat use | A second session works on real data within privacy and cost limits. |
| 3 · Sustain | Pricing or maintenance budget, support and operations | Measure cost per outcome and rehearse restore, rollback and exhaustion. |
| 4 · Expand | The next proven bottleneck | Compare before and after. Remove work that adds no measurable value. |

Adapt the sequence to risk. Move collaboration, offline behavior, safety, billing or privacy into the first milestone whenever the product depends on them.

When using a tracker, split work where someone can already benefit. Link to existing decisions instead of maintaining duplicate status.
