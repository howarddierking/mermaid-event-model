# Event Model

A small DSL and SVG renderer for [Event Modeling](https://eventmodeling.org) diagrams. You describe a system as a sequence of UIs, commands, domain events, read models, and automations; the renderer lays it out as a strict horizontal timeline with swimlanes — actors on top, aggregates on the bottom, commands and read models on the central time axis — so every element in the same causal step lines up vertically across all lanes.

![reference blueprint](blueprint_model_only.jpeg)

**[Try the live demo →](https://howarddierking.github.io/mermaid-event-model/)** — browse the example models with their slice specs, or edit the DSL in the playground, right in your browser.

## Installation

### As an npm package

```sh
npm install @howarddierking/mermaid-event-model d3 mermaid
```

`d3` and `mermaid` are peer dependencies. `mermaid` is optional — you only need it if you use the Mermaid adapter (the default export); the `./core` subpath entry (for standalone SVG rendering) only requires `d3`.

The default export is an array of every diagram definition this package ships (`eventModel` and `sliceTests`), ready to register with Mermaid in one call:

```js
import mermaid from 'mermaid';
import diagramDefinitions from '@howarddierking/mermaid-event-model';

await mermaid.registerExternalDiagrams(diagramDefinitions);
mermaid.initialize({ startOnLoad: true });
```

Any fenced block whose first line is `eventModel` or `sliceTests` will now be routed to the right renderer. To register only one of them, pull the named export:

```js
import { eventModelDefinition, sliceTestsDefinition }
  from '@howarddierking/mermaid-event-model';

await mermaid.registerExternalDiagrams([eventModelDefinition]); // event-model only
```

For standalone use without Mermaid:

```js
import { renderEventModel } from '@howarddierking/mermaid-event-model/core';
import { renderSliceTests } from '@howarddierking/mermaid-event-model/slice-tests-core';

renderEventModel(dslSource, document.getElementById('diagram'));
renderSliceTests(testSource, document.getElementById('tests'));
```

### Via CDN (no build step)

The package is mirrored on jsDelivr. Pair it with an importmap so the bare `d3` and `mermaid` imports resolve:

```html
<script type="importmap">
{
  "imports": {
    "d3": "https://cdn.jsdelivr.net/npm/d3@7/+esm",
    "mermaid": "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs",
    "@howarddierking/mermaid-event-model": "https://cdn.jsdelivr.net/npm/@howarddierking/mermaid-event-model/index.js"
  }
}
</script>
<script type="module">
  import mermaid from 'mermaid';
  import diagramDefinitions from '@howarddierking/mermaid-event-model';

  await mermaid.registerExternalDiagrams(diagramDefinitions);
  mermaid.initialize({ startOnLoad: true });
</script>
```

## Running the examples

The demo pages are published to GitHub Pages at **<https://howarddierking.github.io/mermaid-event-model/>** — a landing page links to the [model viewer](https://howarddierking.github.io/mermaid-event-model/model-viewer.html) for each example model and to the [renderer playground](https://howarddierking.github.io/mermaid-event-model/core-playground.html). To run them locally instead, read on.

Two demo pages, served as static HTML with no build step (mermaid, d3, and marked are loaded from a CDN at runtime):

| Page | What it shows |
| --- | --- |
| `model-viewer.html` | **Canonical demo.** Renders a `.md` model file (markdown prose + the embedded `eventModel` diagram), with a sidebar that lists every slice spec under the matching `<model>-slices/` directory. Switch models with `?model=<basename>`. |
| `core-playground.html` | Standalone DSL textarea + Render button, exercising the core renderer directly without Mermaid. Useful for diagnosing whether a layout bug is in the renderer or in the Mermaid integration. |

Start a local server and open the viewer:

```sh
# from the repo root
python3 -m http.server 8000
```

Then open <http://localhost:8000/model-viewer.html>.

A local HTTP server is required because the JS files are ES modules and most browsers block module imports over `file://`. Locally, the Python server's directory listing is what powers the slice-spec sidebar; on GitHub Pages (which serves no directory listing) the viewer falls back to a per-directory `index.json` manifest generated at deploy time.

The viewer loads `blueprint_dsl_dcb.md` by default and polls for changes every 1.5s — edit any `.md` and the open page re-renders. Try other models with `?model=blueprint_dsl`, `?model=blueprint_dsl_fanin`, or `?model=blueprint_sliceTests`.

The rendered diagram scrolls horizontally — each element gets its own column, so wide models overflow the right edge rather than compressing.

## The DSL

DSL files are markdown — each one is a `.md` file whose DSL lives inside a fenced ```mermaid block. See [`blueprint_dsl.md`](blueprint_dsl.md) for a full aggregate-based example (a hotel booking system) and [`blueprint_dsl_dcb.md`](blueprint_dsl_dcb.md) for the same model rewritten in DCB style (no aggregates, with `reads` clauses on commands). The renderer's parser tolerates either raw DSL or markdown wrappers, so anywhere this README shows raw `eventModel ...` syntax, that's the body of the fenced block. The grammar:

```
eventModel
    actor <Name>
    aggregate <Name>                                        (optional — DCB models omit aggregates)

    ui:<Actor>            <id>["Label"]
    command               <id>["Label"] [reads [<event>, ...]]
        reads [<event>, ...] by <axis>          (further boundary branches;
                                                 an entry may be <event>["Label"])
    domainEvent[:<Agg>]   <id>["Label"]
    externalEvent         <id>["Label"]
    readModel             <id>["Label"]
    automation:<Actor>    <id>["Label"]

    <id> --> <id>

    slice <id>["Label"]
        <id> --> <id>
```

- **actor** — declares a top swimlane (e.g. `Manager`, `Guest`).
- **aggregate** — declares a bottom swimlane representing a bounded context (e.g. `Inventory`, `Payment`). Optional; omit when modeling DCB-style.
- **ui** — a screen owned by an actor; placed in that actor's lane.
- **command** — an intent issued from a UI or automation; placed in the Time lane. Its `reads` clauses declare the consistency boundary — see "Tag axes and boundaries" below.
- **domainEvent** — a fact emitted by an aggregate; placed in that aggregate's lane. If the `:<Aggregate>` qualifier is omitted, the event lands in a synthesized `Events` lane below `Time`.
- **externalEvent** — a fact originating outside the system (e.g. a webhook from a third-party service or a partner integration). Placed in a synthesized `External` lane at the very top of the diagram, above all actor lanes. Rendered with a pale-yellow fill to distinguish from internal domain events.
- **readModel** — a projection read by UIs or automations; placed in the Time lane.
- **automation** — an automated process owned by an actor; placed in that actor's lane.
- **-->** — a flow edge. The canonical pattern is `ui → command → domainEvent → readModel → (ui | automation)`.

Labels are optional; if omitted, the identifier is used as the label.

### Data sections

Commands, domain events, external events, UIs, and read models can include a brace-delimited data section listing typed fields — similar to a Mermaid class diagram:

```
command bookRoom["Book Room"] {
    guestId: UUID
    roomId: UUID
    checkIn: date
    checkOut: date
}
```

Supported types: `string`, `int`, `float`, `decimal`, `boolean`, `date`, `timestamp`, `UUID`.

### Tag axes and boundaries

A field may carry a leading `*`, marking it a **tag axis**: an independent handle a
decision can scope its consistency boundary to.

```
domainEvent booked["Room Booked"] {
    *bookingId: UUID
    *roomId: UUID
    email: string
    checkIn: date
}
```

An event carries zero to N axes and they are **independent** — they never compose
into a key. `booked` above is findable by booking *or* by room. On a `readModel`,
`*` marks the row key instead, and there multiple `*` do compose, because a row is
one thing.

A command's boundary is an **OR of branches**, each pairing one axis with the event
types read on it:

```
command bookRoom["Book Room"] {
    email: string
    roomId: UUID
}
    reads [ra, booked, checkedOut] by roomId
    reads [Registered] by email
```

The axis name refers to a field on the command *and* to a `*` field on every event
in that branch. Branches are OR'd; the bracketed form `by [roomId, email]` AND's
axes within a single branch, narrowing to their intersection.

When exactly one axis is common to the command and every event in the branch, `by`
is derived and the short form still works:

```
command Register reads [Registered] { … }
```

More than one candidate axis is an error, not a guess — write the `by` explicitly.
Reading an event on an axis it does not declare would silently match nothing, so
that is an error too.

The renderer draws these as a two-section node: the label on top, a divider, and the field list below. Clicking a node with fields collapses or expands the data section. Node width is automatically sized to fit the widest label or field text.

### Dynamic Consistency Boundaries (DCB)

In DCB-style models, commands aren't bound to a single aggregate; instead each command declares which past event types it must replay to enforce consistency. Express this with an optional `reads [...]` clause on the command, between the label and the data block:

```
command bookRoom["Book Room"] reads [Registered, ra, booked] {
    guestId: UUID
    roomId: UUID
    checkIn: date
    checkOut: date
}

command hotelProximityTranslator["Hotel Proximity Translator"] reads [checkedIn, checkedOut]
```

The renderer adds a third section to the command box, below the data fields, listing each consumed event prefixed with `«`. The chevron toggle collapses fields and reads together.

`reads` is a directive to the event-sourcing framework about which events to hydrate — **not** a flow edge. It does not affect column ranking, slice membership, or arrow drawing. Auto-slicing (`/mermaid-event-model:add-slices`) ignores `reads` entirely.

A reads entry may carry a label, `reads [checkedIn["Checked In"], guestLeft] by email`. The tag shows an event's label, which the renderer normally takes from the event's declaration. A slice spec's Model section declares only the slice's own elements, so an event named only in a `reads` clause has no declaration there. `spec-slices` writes its label into the entry instead, which keeps the snippet self-contained. A declared element's own label always wins, so a full model has no reason to write one.

DCB models typically omit `aggregate` declarations. Domain events declared without a `:<Aggregate>` qualifier land in a synthesized `Events` lane below `Time`, so the diagram preserves the actors-on-top, events-on-bottom layout without needing aggregate names. Aggregate-based and DCB-based syntax can mix in the same file: aggregate-qualified events still flow to their named lane.

### Slices

A **slice** represents a vertical slice in Event Modeling terminology — a cohesive unit of behavior that cuts across UIs, commands, events, and read models. Declare a slice followed by an indented block of edges; the referenced nodes become the slice's members.

```
slice registration_slice["Registration"]
    reg_ui-->Register
    Register-->Registered
```

The renderer draws a dashed bounding box around the member nodes with the slice's label centered at the top of the box. The indented edges still participate in the overall flow — the slice just groups them visually. Hovering over a slice border highlights it (thicker, darker stroke) so you can identify individual slices when they overlap.

## Slice Tests

The companion `sliceTests` diagram type expresses test specifications for a vertical slice in **Given / When / Then** form. The element kinds (`domainEvent`, `externalEvent`, `command`, `readModel`, `automation`, `ui`) and visual styling match the `eventModel` diagram, so the visual vocabulary is the same on both sides. Four additional kinds are sliceTests-only: `error["<message>"]`, `none["<message>"]`, `clock["<label>"]` and `response["<label>"]` — see [Expressing errors](#expressing-errors), [Expressing an empty result](#expressing-an-empty-result), [Expressing the current date](#expressing-the-current-date) and [Stating an outside service's reply](#stating-an-outside-services-reply) below.

Inside `given`, `when` or `then`, a line the parser doesn't recognise is not dropped. A misspelled kind such as `domianEvent["Room Added"]`, a kind the renderer doesn't know yet, or a missing bracket renders as a dashed red **Unrecognized** box showing the raw line, where the item would have been. Lines starting with `#` are comments and are skipped.

```
sliceTests
    test["<Title>"]
        given
            <kind>["<Label>"] [{ field: type [= example] ... }]
            ...
        when                           (optional — omit for state-view tests)
            <kind>["<Label>"] [{ field: type [= example] ... }]
        then
            <kind>["<Label>"] [{ field: type [= example] ... }]
            ...
```

Each `test` becomes a self-contained card with `Given` / `When` / `Then` row labels on the left and items stacked horizontally to the right. Items can carry the same brace-delimited typed-field data sections as `eventModel` items, with one `sliceTests`-only extension: a field may carry an **example value** (`field: type = value`). Example values make the test case concrete — you can see that the given dates overlap the requested ones, for instance — and they double as fixtures for code generation. They render **value-forward**: a field with an example shows `field = value`, while a field without one falls back to `field: type`. The value is the raw text after `=` (`101`, `"room-101"`, `2026-08-10`, `true`); it's optional, so existing type-only data sections are unaffected. Tests grid-pack into rows that fill the container width, wrapping when the next card would overflow.

Four canonical patterns (state change, state view, external state input, external state output) live in [`blueprint_sliceTests.md`](blueprint_sliceTests.md).

### Expressing errors

A `then` block can list an `error["<message>"]` to assert that the command (or signal) under test must be rejected with that exact message. It is a sliceTests-only kind — it does not appear in `eventModel` diagrams.

```
test["Reject duplicate room number"]
    given
        domainEvent["Room Added"] { roomId: UUID }
    when
        command["Add Room"] { roomNumber: int }
    then
        error["Room with roomNumber already exists"]
```

Errors render as red boxes (`#f87171` fill, `#7f1d1d` stroke), distinct from any other kind so a glance tells you "this test asserts a rejection." Downstream code generation reads the message verbatim: each `error[...]` maps to throwing the target framework's domain exception with the message used unchanged, so the test's rejection assertion stays a one-line mapping from the DSL.

### Expressing an empty result

`none["<message>"]` asserts the opposite of a populated read model: the query the slice describes **matched nothing**. It is not a rejection — nothing went wrong, there is simply nothing to show — so it is a separate kind from `error`, and it renders in neutral grey with a dashed border rather than red.

It exists because a View slice's test is a query, and a query's most interesting case is often the empty one. In a room-availability view whose rows are seeded only out to a booking horizon, a search beyond that horizon must return no rooms — and the naive implementation ("no unavailable row exists") returns *every* room instead. Only an explicit empty-result assertion catches that.

```mermaid
sliceTests
	test["No rooms offered when the stay runs past the seeded horizon"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				throughNight: date = 2027-02-21
			}
		when
			ui["Booking Screen"] {
				checkIn: date = 2027-03-01
				checkOut: date = 2027-03-04
			}
		then
			none["No rooms match the requested dates"]
```

Note the `when` block holds a `ui` rather than a command. For a View slice there is no command under test — the "action" is a person querying the view with criteria, and the `ui` item carries those criteria as example values. Code generation reads them as the query's arguments and the `none[...]` message as the expected empty-state text.

An error may also carry a **stable code** between the kind and the label:

```
        error guest-already-registered["A guest cannot be registered more than once"]
```

The code is the machine-branchable identifier a client keys on; the label is prose
that can be reworded or translated without breaking anyone. Codes are all-hyphen
lowercase, and generation derives the exception type from them
(`guest-already-registered` → `GuestAlreadyRegistered`). The code is optional, so
existing specs keep parsing — but without it a generator has to invent one, and
inventing it from the message means rewording the message silently breaks clients.

### Expressing the current date

Some decisions depend on when they're made: Check-in refuses a guest who arrives before their stay begins. No event carries the current date, and the guest doesn't supply it, so a test states it with a `clock` item in `given`:

```mermaid
sliceTests
	test["Refuses a check-in before the stay begins"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
			clock["Today"] {
				date: date = 2026-09-09
			}
		when
			command["Check-in"] {
				bookingId: UUID = "bk-001"
			}
		then
			error too-early-to-check-in["Check-in opens on the first day of the stay"]
```

When the time of day matters, state it as a timestamp instead, `clock["Now"] { time: timestamp = 2026-09-12T11:00:00Z }`: the automatic check-out acts only from 11:00 on the guest's checkout date.

A clock is a precondition, not a recorded fact, so it isn't an event and it renders in its own violet. Code generation reads it as the clock the decision is given, which keeps the decision a pure function of its inputs.

### Stating an outside service's reply

Some commands call an outside request/reply service while they decide: Book Room asks the payment gateway to authorize a hold on the guest's card, and refuses the booking if the gateway declines. An automation can do the same before it issues its command: the Folio Mailer sends the guest's folio through the email gateway, and records it only if the gateway accepts the message. The service's answer isn't an event and nobody records it, so a test states it with a `response` item in `given`:

```
sliceTests
	test["Refuses a booking when the card is declined"]
		given
			domainEvent["Room Added"] {
				roomNumber: int = 101
				nightlyRate: decimal = 180.00
			}
			response["Authorize Hold"] {
				approved: boolean = false
			}
		when
			command["Book Room"] {
				roomNumber: int = 101
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
		then
			error card-declined["The card was declined"]
```

Like a clock, a response is an input the decision is given, so it renders in its own cyan rather than as an event. Code generation reads it as a stub of the service, which keeps the decision testable without the real one. A test with no `response` for a call means the decision did not make that call.

### Expressing that nothing happened

A `then` block lists the complete set of outcomes: anything not listed did not happen. So a `then` with no items asserts that **nothing was emitted and nothing failed**. That is the shape of an idempotent no-op: a clock tick for a week already extended, a command whose work is already done, an automation with nothing to act on.

```mermaid
sliceTests
	test["Ignores a second tick in the same week"]
		given
			domainEvent["Booking Window Extended"] {
				weekOf: date = 2026-10-12
			}
		when
			externalEvent["Week Elapsed"] {
				occurredAt: date = 2026-10-16
			}
		then
```

Use an empty `then` for Command, Automation and Translation tests. A View's empty result still uses `none[...]`, because it is an answer the screen shows and the label carries that message.

Completeness applies to whole items only. Inside an item, an omitted field still means "don't care", so leaving a field out cannot assert that it is empty.

### Authoring tests in slice spec files

The [`spec-slices` skill](#claude-code-plugin) stamps out one markdown spec file per slice declared in your `eventModel`, into a sibling `<model>-slices/` directory. Each spec has three sections:

- `## Model` — a `mermaid` fenced `eventModel` snippet of just this slice's elements + edges, mechanically derived from the parent model. Re-running the skill refreshes this section automatically as the parent model evolves.
- `## Description` — your prose. Describe the slice's user-visible capability, why it matters, and what invariant it preserves. Edit freely; the skill never overwrites it.
- `## Tests` — your test specifications, authored in the `sliceTests` DSL inside a `mermaid` fenced block. This section is also user-owned; edit freely.

A slice whose command or automation calls an outside request/reply service adds a fourth, optional section between Description and Tests. The event model doesn't draw these calls, so this is where a code generator finds them:

- `## Services` — a `yaml` fenced block listing each call: its `name`, the `service`, the `caller` (the id of the element that makes the call), `when` it is made and what each reply leads to, and its `request` and `reply` fields, typed with the DSL's field types. A generator emits one interface per service and one method per call, injected into the caller.

```yaml
calls:
  - name: Authorize Hold
    service: Payment Gateway
    caller: bookRoom
    when: After every other check passes. Declined refuses with card-declined.
    request:
      cardToken: string
      amount: decimal
    reply:
      approved: boolean
      authorizationId: string
```

Every `response["<name>"]` in that spec's tests must name a call declared here, using fields from its `reply`; the responses become the generated tests' stubs. Like Description, this section is user-owned and `spec-slices` never overwrites it. The full definition, including the rules and how a code generator reads it, is [`skills/spec-slices/services.md`](skills/spec-slices/services.md). It lives with the skills so it ships with the plugin.

You can author these tests by hand, or drive them with the [`add-tests` skill](#claude-code-plugin): describe the behavior in natural language ("books a room for a registered guest", "rejects a duplicate room number") and the skill infers the flow type, grounds every element and field against the slice's Model snippet, includes only the field subset your description exercises, and appends the result to `## Tests` without touching existing tests. If your description references an attribute the slice's model doesn't carry, it's raised back to you as a completeness gap rather than invented.

Inside `## Tests`, write one or more `test[...]` declarations that exercise the slice. Each test should:

- State preconditions in `given` — events that have already occurred, plus any read models that must be present, before the slice runs.
- Name the action in `when` — usually a `command`. Omit `when` for state-view slices that just project a read model from prior events.
- Assert outcomes in `then` — emitted events, populated read models, or signals to external systems.

Use data sections on the items to spell out the field-level shape of each precondition or outcome — exactly the same syntax as `eventModel` data sections (`{ name: type ... }`). The model-viewer renders the spec exactly as you'd see it on the diagram, so the prose, the model snippet, and the test assertions all live and travel together as the slice evolves.

A typical state-change spec, schematically:

```
## Tests

(mermaid fenced block)
sliceTests
    test["Books a room when guest is registered and room exists"]
        given
            domainEvent["Registered"] {
                guestId: UUID
            }
            domainEvent["Room Added"] {
                roomId: UUID
            }
        when
            command["Book Room"] {
                guestId: UUID
                roomId: UUID
            }
        then
            domainEvent["Room Booked"] {
                bookingId: UUID
                guestId: UUID
                roomId: UUID
            }
```

These specs are intended to be the canonical record of each slice's intent and behavior — readable as documentation, parseable for validation, and structured enough to drive code generation downstream.

## Using it as a Mermaid chart type

Once registered (see [Installation](#installation)), any fenced block whose first line is `eventModel` is routed to our renderer:

```html
<pre class="mermaid">
eventModel
  actor Guest
  aggregate Inventory
  ui:Guest booking_ui["Booking Screen"] {
    roomId: UUID
    checkIn: date
    checkOut: date
  }
  command bookRoom["Book Room"] {
    guestId: UUID
    roomId: UUID
    checkIn: date
    checkOut: date
  }
  domainEvent:Inventory booked["Room Booked"] {
    bookingId: UUID
    guestId: UUID
    roomId: UUID
    bookedAt: timestamp
  }
  booking_ui-->bookRoom
  bookRoom-->booked
</pre>
```

The adapter (`event-model-mermaid.js`) implements Mermaid's external-diagram contract: `detector` matches the `eventModel` header, `parser.parse` calls `parseEventModel` and stashes the model, and `renderer.draw` grabs the `<svg>` Mermaid has already inserted into the DOM and populates it via the shared `drawInto` routine — the same one the standalone demo uses, so any visual change lands in both paths.

## How layout works

The renderer (`event-model.js`) has three stages:

1. **Parse** — `parseEventModel(src)` reads the DSL into `{ actors, aggregates, elements, edges, slices }`. Each element carries optional `fields` (data section) and `reads` (DCB consume list).
2. **Rank** — `computeRanks` runs a DFS to identify back-edges (so cycles like `paymentSucceeded ↔ paymentsToProcess` don't blow up), then performs Kahn's topological sort of the forward DAG with declaration order as the tiebreaker. Each element gets a unique column — no two elements share an x-position, even across lanes. `reads` is ignored at this stage since it isn't a flow edge.
3. **Layout + draw** — `layoutEventModel` builds the lane stack (an optional `External` lane on top → actors → Time → aggregates → an optional `Events` lane on the bottom; the two synthesized lanes only appear when the model contains an `externalEvent` or an unqualified `domainEvent`, respectively), places each element at `(column × colWidth, lane.y)`, and auto-sizes node width and height to fit content; `renderEventModel(src, target)` uses d3 data joins to draw lane bands, a dashed time axis, edges (as vertical bezier curves connecting top/bottom of nodes across lanes), and multi-section nodes with collapsible data and reads sections.

Because columns are a true topological order, the horizontal position of any node is its earliest possible time given the causal edges you declared — the core property an Event Model needs.

## Claude Code plugin

This repo doubles as a [Claude Code plugin](https://code.claude.com/docs/en/plugins) that exposes authoring skills for Event Model DSL files.

This repository is also a plugin marketplace. It lists this plugin and the bindings that build
an application from a model ([collie](https://github.com/howarddierking/event-model-binding-collie)
for Go, [axon](https://github.com/howarddierking/event-model-binding-axon) for Java):

```bash
claude plugin marketplace add howarddierking/mermaid-event-model
claude plugin install mermaid-event-model@mermaid-event-model
```

| Skill | Description |
| --- | --- |
| `/mermaid-event-model:event-model` | Authors or extends a DSL file from a natural-language description. Adds actors, aggregates, UIs, commands, events, read models, and automations using the project's grammar and conventions. Resolves the target file from the argument or, if absent, the most recently referenced file in the conversation. |
| `/mermaid-event-model:add-slices` | Analyzes data flow in a DSL file and proposes vertical slice groupings. Identifies command slices (ui → command → event) and read slices (event → readModel → ui/automation), presents them for review, then applies them. |
| `/mermaid-event-model:spec-slices` | Stamps out one markdown specification file per `slice` declared in the DSL into a sibling directory `<dsl-file>-slices/`. Each spec has a Model section (auto-extracted snippet, refreshed on re-run), a Description (prose intent), and a Tests section authored in the [`sliceTests` DSL](#slice-tests). Description and Tests are user-owned and preserved across re-runs. Intended to drive both validation and code generation downstream. |
| `/mermaid-event-model:add-tests` | Authors `sliceTests` Given/When/Then tests for a slice from a natural-language intent and appends them to that slice's spec file. Infers the target slice from the test's action element (its command, or read model for a view test) so you rarely name it, and infers the flow type (state change, rejection, state view, external input/output) from the slice shape, includes only the field subset the test's language exercises, and — like `validate-completeness` — refuses to invent data: any attribute you reference that the slice's model doesn't carry is raised back to you before anything is written. Existing tests, Description, and Model round-trip unchanged. |
| `/mermaid-event-model:validate-completeness` | Checks the [information completeness principle](https://www.pradhan.is/blogs/event-modelling-best-practices) — traces every field in every UI and read model backward through events and commands to verify no data is assumed or missing. Reports gaps with suggested fixes. |
| `/mermaid-event-model:create-event-model` | Seeds a project with a new Event Model: writes a markdown file holding a blank `eventModel` skeleton inside a fenced `mermaid` block (defaults to `blueprint_dsl.md`) plus a sibling `model-viewer.html` page that renders it and lists any companion slice specs. Pass `--example` to seed the hotel-booking reference model instead. |

Each skill accepts an optional target path; they default to `blueprint_dsl.md`.

### Local plugin development

The plugin skills live at [`skills/`](skills/) and the manifest at [`.claude-plugin/plugin.json`](.claude-plugin/plugin.json). The top-level `.claude/skills/` is a symlink to `skills/` so the skills also work as project-scoped slash commands while editing this repo (without the `mermaid-event-model:` namespace prefix).

## Bindings

A binding turns an Event Model into running software for a particular stack: language, framework, and infrastructure. Bindings live in their own repositories, never in this one. Each takes the DSL (and the slice specs derived from it) as input and produces software as output, so the DSL is the only contract between a model and whatever implements it. Keeping bindings separate means no binding can quietly shape the DSL.

No bindings exist yet. If you build one, open an issue or PR to have it listed here.

## Files

- `model-viewer.html` — canonical demo: renders a model `.md` plus the linked `<model>-slices/` directory, with sidebar navigation.
- `core-playground.html` — DSL textarea + Render button exercising the core renderer directly (no Mermaid).
- `index.js` — combined Mermaid registration entry: default export is the array of every diagram definition this package ships.
- `event-model.js` — core ES module: `parseEventModel`, `computeRanks`, `layoutEventModel`, `drawInto`, `renderEventModel`. Takes `d3` as a peer dependency.
- `event-model-mermaid.js` — Mermaid adapter that registers `eventModel` as an external diagram type.
- `slice-tests.js` — core ES module for the Slice Tests diagram: `parseSliceTests`, `layoutSliceTests`, `drawInto`, `renderSliceTests`.
- `slice-tests-mermaid.js` — Mermaid adapter that registers `sliceTests` as an external diagram type.
- `blueprint_dsl.md` — reference DSL (aggregate-based), DSL embedded in a `mermaid` fenced block.
- `blueprint_dsl_dcb.md` — same model rewritten in DCB style: no aggregates, with `reads [...]` clauses on commands.
- `blueprint_dsl_fanin.md` — fan-in stress test: 16 events updating one read model.
- `blueprint_sliceTests.md` — Slice Tests reference DSL (Given / When / Then patterns).
- `<model>-slices/` — per-model directories of slice spec markdown files, written by the `spec-slices` skill.
- `skills/` — Claude Code skills for DSL authoring (auto-slicing, completeness validation, demo generator).
- `.claude-plugin/plugin.json` — Manifest that makes this repo installable as a Claude Code plugin.
- `.claude-plugin/marketplace.json` — The marketplace: this plugin and the binding plugins.
- `.claude/skills/` — symlink to `skills/` so the same skills also work as local project-scoped commands while developing in this repo.
- `blueprint_model_only.jpeg`, `blueprint_large.jpg` — the target visuals the renderer approximates.
