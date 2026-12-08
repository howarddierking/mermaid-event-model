---
name: validate-completeness
description: Analyze an Event Model DSL file for information completeness — verify that every field displayed in a UI or read model is traceable back through events and commands, with no gaps or assumed data.
argument-hint: [dsl-file-path]
---

# Validate Information Completeness

You are analyzing an Event Model DSL file to verify it satisfies the **information completeness principle**: every field in every view must be traceable to an event, and every event must be reachable through a command. The blueprint must account for all information — no implicit data, no hidden side effects, no assumed fields.

Reference: https://www.pradhan.is/blogs/event-modelling-best-practices

## Input

Read the DSL file at: `$ARGUMENTS`

If no argument is provided, default to `blueprint_dsl.md` in the project root.

**DSL files are markdown.** Each one is a `.md` file whose DSL lives inside a fenced ```mermaid block whose first content line is `eventModel`. When analyzing for completeness, focus on the lines INSIDE that fence — they hold the element declarations, data sections, and edges. The markdown structure outside the fence is descriptive prose and doesn't affect traceability.

**Also read the slice specs, if they exist.** For a model at `<path>/<model>.md`, the sibling directory `<path>/<model>-slices/` holds one spec per slice. Two parts of each spec are sources of information the diagram doesn't draw:

- `## Services`: the outside request/reply service calls the slice's command, automation or screen makes, with their `reply` fields. The format is defined in [`../spec-slices/services.md`](../spec-slices/services.md).
- `## Description`: where a value that is calculated, rather than copied, gets its rule (a total, a status, a hold amount), and where a renamed field is explained.

If there is no spec directory, trace from the model alone, and say in the summary that service replies and derivation rules couldn't be checked.

## The Information Completeness Principle

Three rules must hold:

1. **Field traceability** — Every field displayed in a UI or present in a read model must originate from a domain event earlier in the flow. If a UI shows a field that no upstream event carries, the model is incomplete.

2. **Command-to-event connection** — Every command must produce at least one domain event. Every domain event must be reachable from a command (or from an external system event). No hidden side effects.

3. **No assumed information** — Data dependencies cannot be implicit. If a read model needs a field, an event must supply it. If a UI displays a field, a read model or event must carry it. Implementation cannot be left to "figure it out."

## How to Analyze

Work **backward** through the data flow — start from what the user sees (UIs) and trace each field back to its source.

### Step 1: Parse the DSL

Extract all elements with their types, fields, and edges. Build a dependency graph.

### Step 2: For each UI, trace fields backward

For every field in a UI element:

1. Find the upstream element(s) connected by edges (typically a read model, or directly a domain event).
2. Check whether that upstream element declares the field (same name and compatible type).
3. If the upstream is a **read model**, continue tracing: find the domain event(s) that feed into the read model and check that they carry the field.
4. If the upstream is a **domain event**, the field is sourced — but continue to verify that a command or prior event supplies the data needed to produce it.
5. If no upstream element carries the field but the screen's outgoing command does, it is an **input**: something the user enters (`email`, `checkIn`), not something shown to them. Mark it "input". It is sourced by the user.

### Step 3: For each read model, trace fields backward

For every field in a read model:

1. Find the domain event(s) connected by incoming edges.
2. Check whether at least one upstream event declares the field.
3. If no upstream event carries the field, it is a gap.

### Step 4: For each domain event, trace fields backward

For every field in a domain event:

1. Find the command(s) connected by incoming edges.
2. The field is sourced if ANY of these holds, checked in order. Record which one, because it goes in the trace table:
   - **command**: the command declares the field.
   - **system-generated**: the system produces it at event-creation time (`UUID` identifiers, `timestamp` fields like `registeredAt`, `bookedAt`).
   - **via reads**: an event in one of the command's `reads [...]` clauses carries it. A DCB command copies facts from the events it reads, for example `Checked In` taking `guestName` from `Registered`. `reads` is not a flow edge and isn't drawn, but it is a real source of data.
   - **service reply**: a call declared in the slice's `## Services` whose `caller` is this command lists the field in its `reply` (`authorizationId` from `Authorize Hold`).
   - **derived**: the value is calculated from fields sourced in the ways above, and the slice's Description states the rule (`totalCost` = `nightlyRate` × nights). A calculated value whose rule nobody wrote down is a gap.
3. If none holds, it is a gap.

### Step 5: For each command, trace fields backward

For every field in a command:

1. Find the UI or automation connected by incoming edges.
2. Check whether the upstream element declares the field.
3. If the upstream is an automation, check whether the read model feeding the automation carries the field.
4. Otherwise, check for a **service reply**: a call in the slice's `## Services` whose `caller` is the upstream UI or automation, with the field in its `reply`. For example, a card token the guest's browser gets from the payment gateway and sends with the command, without the screen showing it, or a `messageId` an automation gets back from an email gateway.
5. If none holds, it is a gap.

### Step 6: Check the `## Services` sections

For every spec with a `## Services` section, check the rules in [`../spec-slices/services.md`](../spec-slices/services.md):

- every call has `name`, `service`, `caller`, `when`, `request` and `reply`, and every field uses a DSL type,
- every `caller` is an element of that slice,
- every `response["<name>"]` in the spec's tests names a declared call and uses only fields from its `reply`, with the declared types.

Report each violation as a gap. Then look for the opposite: a field whose only plausible origin is an outside service (a gateway reference, a token, a message id, a decline reason) but which no declared call returns. Report it as a gap, and suggest declaring the call in that slice's `## Services`.

### Step 7: Check for orphans

- Commands with no incoming edge (no UI or automation triggers them)
- Domain events with no incoming command
- Read models with no incoming domain event
- UIs with no incoming read model AND no outgoing command (completely disconnected)

## Field matching rules

- Match fields by **name** (case-insensitive).
- Types should be compatible but don't need to be identical (e.g., `string` can carry a `UUID` value).
- A field like `guestId: UUID` in an event can originate from a command that also has `guestId: UUID`, even if the UI that triggered the command doesn't have it — as long as SOME upstream element in the chain provides it.
- System-generated fields (typically `*Id: UUID`, `*At: timestamp`, `*edAt: timestamp`) are allowed to appear in events without a command source. Flag them as "system-generated" rather than "missing."
- **Read-model fields can be derived too.** A status, a count, a flag or a total that the projection calculates from its events (`isAvailable`, `cleaningStatus`, `transactionCount`) is sourced if the slice's Description states how. Mark it "derived". The same goes for a row key the projection creates rather than copies, such as a `night` produced by expanding a date range.
- **Renamed fields** (`guestCheckOut` holding an event's `checkOut`) are sourced when the Description says so. Mark them "renamed". An undocumented rename is a gap, because the next reader can't tell it from a missing field.

## Output format

Present the results as a structured report:

### 1. Summary

State whether the model is **complete** or **has gaps**, with a count of issues found.

### 2. Field trace table

For each UI, list every field and its trace path:

```
UI: "Booking Screen" (booking_ui)
  roomId: UUID
    <- readModel "Room Availability" (avail) [roomId: UUID]     OK
    <- domainEvent "Room Added" (ra) [roomId: UUID]             OK
  roomType: string
    <- readModel "Room Availability" (avail) [roomType: string] OK
    <- domainEvent "Room Added" (ra) [roomType: string]         OK
  checkIn: date
    <- (no upstream read model carries this field)              GAP
```

### 3. Gaps list

Collect all gaps into a single list with:
- The element where the gap was found
- The missing field
- Where it was expected to come from
- A suggested fix (e.g., "add `checkIn: date` to the Room Availability read model", "add a new event that carries this field", "state the rule in the Description", or "declare the call that returns it in the slice's `## Services`")

In the field trace table, mark each sourced field with how it is sourced: `OK` (an upstream element carries it), `input`, `system-generated`, `via reads`, `service reply`, `derived` or `renamed`. Only `GAP` lines count as gaps.

### 4. Orphan elements

List any elements with no incoming or outgoing connections where expected.

## Important

- Do NOT modify the DSL file. This skill is analysis-only.
- If a field has multiple possible upstream paths (e.g., a read model fed by two events), it is sufficient for ANY one path to supply the field.
- Be precise about which specific edge/path has the gap — don't just say "field X is missing," say where in the chain it breaks.
