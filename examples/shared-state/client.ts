import { Effect, Schema } from "effect"
import { type Edit, Reply, Title } from "./contract.ts"

const input = document.querySelector("input")!
const save = document.querySelector<HTMLButtonElement>("form button")!
const status = document.querySelector<HTMLElement>("[role=status]")!
const toggle = document.querySelector<HTMLButtonElement>("#toggle")!
let revision = 0
let pending: typeof Edit.Type | undefined

function show(item: typeof Title.Type) {
  if (item.revision < revision) return
  revision = item.revision
  document.querySelector("strong")!.textContent = item.title
}

toggle.onclick = () => {
  const editor = document.querySelector("section")!
  editor.hidden = !editor.hidden
  toggle.textContent = editor.hidden ? "Return to editor" : "Leave editor"
}

const request = (edit?: typeof Edit.Type) => Effect.tryPromise(async signal => {
  const response = await fetch("/title", edit
    ? { signal, method: "POST", body: JSON.stringify(edit) }
    : { signal })
  if (!response.ok) throw Error(response.statusText)
  return await response.json() as unknown
})

const refresh = request().pipe(
  Effect.flatMap(Schema.decodeUnknownEffect(Title)),
  Effect.match({
    onSuccess: show,
    onFailure: () => { status.textContent = "Could not read title" }
  })
)
document.querySelector<HTMLButtonElement>("#refresh")!.onclick = () => Effect.runFork(refresh)
input.oninput = () => {
  pending = undefined
  save.textContent = "Save"
  status.textContent = ""
}

function feedback(result: typeof Reply.Type) {
  switch (result.kind) {
    case "applied":
      return "Saved"
    case "replayed":
      return revision > result.committed ? "Earlier edit saved. A newer title is shown." : "Saved"
    case "conflict":
      return "The saved title changed. Review it before saving your draft again."
    case "reused":
      return "This edit ID was already used. Save again to send a new edit."
    case "invalid":
      return "Use 1 to 100 characters after trimming spaces."
  }
}

document.querySelector("form")!.onsubmit = event => {
  event.preventDefault()
  if (save.disabled) return
  pending ??= { id: crypto.randomUUID(), revision, title: input.value }
  const operation = pending
  status.textContent = "Pending " + operation.title
  save.disabled = true
  Effect.runFork(request(operation).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Reply)),
    Effect.match({
      onSuccess(result) {
        if ("current" in result) show(result.current)
        if (operation !== pending) return
        pending = undefined
        save.textContent = "Save"
        status.textContent = feedback(result)
      },
      onFailure() {
        if (operation !== pending) return
        status.textContent = "Unconfirmed"
        save.textContent = "Retry"
      }
    }),
    Effect.ensuring(Effect.sync(() => { save.disabled = false }))
  ))
}

Effect.runFork(refresh)
