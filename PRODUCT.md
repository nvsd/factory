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

Use [the setup prompt](SETUP.md) to capture the first brief and create FEATURES.md. Group rows by the outcome they serve. Repeat this header for each outcome.

| ID | User action | Visible success | Failure and recovery | Evidence and source | Scope |
| --- | --- | --- | --- | --- | --- |
| F-01 | Choose a new event date | Both volunteers see the confirmed date | If someone else already changed it, keep the suggested date for review | Proposed example | Now |

Replace the example with project evidence. A prior feature can be observed and still be out of scope. Never use a reference's internal design as evidence that a feature belongs in the product.
