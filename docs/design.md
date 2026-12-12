# Interaction contract

Applications must feel instant and avoid loading indicators, skeletons and blocking spinners wherever possible. Design for a first visit, a return visit and a failure. Preload route data, read from local collections (`@tanstack/react-db`), show useful known content immediately and keep drafting possible while data syncs. Distinguish unknown history from an empty result. Avoid spinners and blocking overlays.

| Situation | Expected response |
| --- | --- |
| Reversible edit | Reflect it immediately. Reconcile in place when a remote owner responds. |
| Rejection | Preserve the draft and offer the next useful action. Explain who can resolve a conflict. |
| Slow work | Show real stages, ownership, a way to leave and a way to return. Announce important changes accessibly. |
| Irreversible action | Show audience, consequence and cost. Wait for confirmation before reporting success. |
| Navigation | Preserve focus, scroll, selection and drafts. A background event never takes over the view. |
| Collaboration | Scope presence to authorized surfaces. Joining or following is explicit. Stop at a privacy boundary. |

Use typography and spacing for hierarchy. Use semantic color and a second cue for state. Use motion to show where an object came from or where it went. Respect reduced motion. Test keyboard-only use, zoom, a narrow viewport and a stalled connection.

Start with one primary action. Bring secondary controls into the flow when people need them. Make the next step easy to find on return.

Try realistic extremes such as a long label, an interrupted draft or a concurrent update. Check whether the important thing stays readable, reachable and stable. Remove visual noise before adding decoration.
