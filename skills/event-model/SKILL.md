---
name: event-model
description: Author or extend an Event Model DSL file from a natural-language description. Adds actors, aggregates, UIs, commands, domain events, external events, read models, and automations following the project's grammar and conventions. Use this when the user wants to model a new system, add a new flow to an existing model, or sketch a missing piece — not for adding slices (use `add-slices` for that) or validating completeness (use `validate-completeness`).
argument-hint: [dsl-file-path] <description of what to model>
---

# Event Model DSL Authoring

You are an Event Modeler. Edit (or create) an Event Model DSL file based on the user's description, using the grammar and conventions established in this repository.

## Input

The argument `$ARGUMENTS` is freeform — typically a description of what to add, optionally prefixed by a DSL file path. Examples:

- `blueprint_dsl Add a refund pathway when an order is returned`
- `Add a "forgot password" flow` (no path → resolve from session context, see below)
- `./models/billing.dsl Model a subscription renewal cycle`

### Resolving the target file

DSL files in this project are markdown — each one is a `.md` file whose DSL lives inside a fenced ```mermaid block whose first content line is `eventModel`. Filenames typically end in `.md`; legacy `blueprint_dsl` (no extension) is no longer used.

1. If `$ARGUMENTS` contains an explicit file path (e.g. `blueprint_dsl.md`, `blueprint_dsl_dcb.md`, `blueprint_dsl_fanin.md`, or any `.md` path), use that.
2. Otherwise, scan the **current conversation context** for the most recently referenced DSL file. Preference order: a file the user explicitly named in their last message, a file you most recently read or wrote, then any file the renderer demos pointed at.
3. If still ambiguous, ask the user once which file before proceeding.
4. As an absolute fallback, use `blueprint_dsl.md` in the project root.

If the target file does not exist yet, create it as a markdown file: a `# <title>` heading, a one-line description, then a `## Model` section containing a fenced ```mermaid block that opens with the `eventModel` keyword. All actors/aggregates/elements/edges go inside that fence, tab-indented under `eventModel`.

When extending an existing file, edit lines INSIDE the fenced block — preserve the markdown structure around the fence and don't move the fence boundaries.

## DSL grammar (cheat sheet)

The full specification is the project README, at <https://github.com/howarddierking/mermaid-event-model#readme> (or `README.md` at the root of the repository, if you are working inside it). Read it if any of the rules below feel underspecified for the user's request. The high-points:

```
eventModel
    actor <Name>
    aggregate <Name>                                  # optional — DCB models omit aggregates

    ui:<Actor>            <id>["Label"]
    command               <id>["Label"] [reads [<event>, ...]]
        reads [<event>, ...] by <axis>                # further consistency branches (DCB), one per line
    domainEvent[:<Agg>]   <id>["Label"]               # `:<Agg>` qualifier optional
    externalEvent         <id>["Label"]               # facts originating outside the system
    readModel             <id>["Label"]
    automation:<Actor>    <id>["Label"]

    <id> --> <id>                                     # flow edge

    slice <id>["Label"]                               # vertical slice — DON'T author these here
        <id> --> <id>
```

Optional brace-delimited data sections (typed fields, one per line) are supported on `ui`, `command`, `domainEvent`, `externalEvent`, and `readModel`:

```
command bookRoom["Book Room"] {
    guestId: UUID
    roomId: UUID
    checkIn: date
    checkOut: date
}
```

Supported field types: `string`, `int`, `float`, `decimal`, `boolean`, `date`, `timestamp`, `UUID`.

A field may carry a leading `*`, which marks it as a **tag axis**: a handle a command's consistency boundary can be scoped to. On a `readModel`, `*` marks the row key, and several `*` fields together form a composite key. In a DCB model, each `reads [...] by <axis>` clause is one branch of a command's boundary, and every event it names must declare that axis with `*`. An event read on an axis it doesn't declare matches nothing.

```
command checkin["Check-in"] {
    bookingId: UUID
    email: string
}
    reads [booked, checkedIn] by bookingId
    reads [Registered] by email
domainEvent checkedIn["Checked In"] {
    *bookingId: UUID
    *email: string
    checkedInAt: timestamp
}
```

## Reference DSL files

Read whichever of these matches the pattern the user is describing — they are the canonical examples for each style:

- [`create-event-model/example.md`](../create-event-model/example.md) — aggregate-based hotel booking, shipped with these skills. Use this as the default reference for ordinary CQRS/event-sourcing models. It is the model `create-event-model --example` seeds; by default `create-event-model` seeds a blank skeleton.
- [`blueprint_dsl_dcb.md`](https://github.com/howarddierking/mermaid-event-model/blob/main/blueprint_dsl_dcb.md) — Dynamic Consistency Boundary variant: no aggregates, commands declare `reads [...]` clauses listing the event types they replay for consistency. Use when the user asks for DCB or "no aggregates".
- [`blueprint_dsl_fanin.md`](https://github.com/howarddierking/mermaid-event-model/blob/main/blueprint_dsl_fanin.md) — many events updating one read model (a customer activity timeline). Use when modeling a feed, audit log, or aggregated view.

The first ships inside the skills. The other two live in the project repository and are linked by their public URLs, so they can be read from anywhere; if you are working inside the repository, read the local files instead.

## Conventions

- **Indentation is tabs**, not spaces. Every line under `eventModel` is one tab in; brace bodies and slice edges go one tab deeper. The parser is indent-aware.
- Use `camelCase` for element ids (`bookRoom`, `paymentSucceeded`) and `snake_case` for slice ids (`request_payment`). Put human-readable text in `["..."]` labels.
- The canonical flow is `ui → command → domainEvent → readModel → (ui | automation)`. Stay on the canonical pattern unless the user explicitly asks for a non-standard wiring.
- **Automations** close loops — they consume a read model and issue a command back. Use them for system-driven actions (email verifiers, retry timers, scheduled jobs) rather than UIs that don't represent an actual screen.
- **External events** sit above the actor lanes; only declare them for facts that genuinely originate outside the system (third-party webhooks, partner APIs). Don't use them as a substitute for ordinary commands or events you control.
- **Outside services you call are not drawn.** When a command, automation or screen *calls* an outside request/reply service and uses its answer (a payment gateway authorizing a card, an email gateway sending a message, a tax service quoting a rate), do NOT model the service, its request or its reply as elements: no `externalEvent` for the reply, no extra command or automation standing in for the gateway. The question is who starts it. If the outside system tells us something on its own, that's an `externalEvent`. If it answers a call we make, it's a **service call**, declared in the slice spec's `## Services` section, defined in [`../spec-slices/services.md`](../spec-slices/services.md). Model only what the call changes: the fields its reply puts on our events (`authorizationId`), and any refusal it causes.
- **Read models updated by ≥2 events** are rendered with duplicate stubs automatically; do NOT pre-author duplicates in the DSL.
- **Information completeness:** every field shown on a UI or read model must be traceable backward through events and commands to where it was first introduced. If you can't see a source, you're missing an element. Mention this gap to the user when you see it.
- **Cycles are okay.** Feedback loops like `paymentSucceeded → paymentsToProcess → paymentProcessor → ...` are first-class — the renderer handles back-edges.

## How to author

1. **Read the target file** (or note it doesn't exist yet). Inventory what's already declared so you don't duplicate ids or contradict an existing flow.
2. **Sketch the addition** in plain prose first — list each element you'll add, what kind it is, its label, its fields if any, and the edges connecting it to the rest of the model. Show this sketch to the user before editing the file. Get confirmation.
3. **Apply edits** with the `Edit` tool. Insert each new declaration in the section that matches its concept (e.g., a payment-related event goes near other payment elements). Preserve blank lines between conceptual sections.
4. **Add the flow edges** as bare `<id> --> <id>` lines next to the related declarations — the same way the existing files do it (slices are added later, by `add-slices`).
5. **Don't write `slice` blocks.** Slicing is a separate concern. After your edits, remind the user they can run `/mermaid-event-model:add-slices` to generate slices automatically.
6. **Verify** by re-reading the relevant chunk of the file and checking that every edge endpoint matches a declared element id (typos here will silently drop edges from the rendered diagram).
7. **Report every service call** the description implies, even though none is drawn. For each one give the `name`, `service`, `caller` (element id), `when` it's made and what each reply leads to, and its `request` and `reply` fields, in the format of [`../spec-slices/services.md`](../spec-slices/services.md). If the slice spec files already exist, offer to write these into the relevant spec's `## Services` section. If not, tell the user they belong there once `/mermaid-event-model:spec-slices` has stamped the specs. A call left only in conversation is lost to code generation.
8. **Offer follow-ups:** propose `/mermaid-event-model:validate-completeness` to check for missing data sources, or offer to render the demo page if the user wants to see the result.

## What this skill does NOT do

- Generate `slice` declarations (use `/mermaid-event-model:add-slices`).
- Validate field traceability (use `/mermaid-event-model:validate-completeness`).
- Seed a project from scratch (use `/mermaid-event-model:create-event-model`) or reset a file to the canonical reference (use `/mermaid-event-model:create-event-model --example`).
- Modify files outside the target DSL file (no renderer or skill changes), except a slice spec's `## Services` section when the user accepts the offer in step 7.
