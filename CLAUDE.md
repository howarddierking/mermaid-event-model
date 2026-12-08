# CLAUDE.md

Guidance for Claude Code working in this repo. The README is the canonical
human-facing reference for the DSL and the published npm package; this file
focuses on what Claude needs to know to move efficiently.

## Repository purpose

A DSL and SVG renderer for [Event Modeling](https://eventmodeling.org)
diagrams, plus authoring skills for working with the DSL inside Claude
Code. Published as the `@howarddierking/mermaid-event-model` npm package
(default export registers as a Mermaid external diagram type; `./core`
subpath exposes standalone renderers for use without Mermaid).

Two diagram kinds: `eventModel` (the model itself — actors, commands,
events, read models, slices, etc.) and `sliceTests` (Given/When/Then test
specs for a single slice, sharing the visual vocabulary of `eventModel`).

## Layout at a glance

| Path | What |
| --- | --- |
| `event-model.js` / `event-model-mermaid.js` | Core renderer + Mermaid adapter for the `eventModel` diagram. |
| `slice-tests.js` / `slice-tests-mermaid.js` | Core renderer + Mermaid adapter for the `sliceTests` diagram. |
| `index.js`, `package.json` | npm entry points. Default export bundles both diagram definitions. |
| `model-viewer.html`, `core-playground.html` | Static demo pages (no build step). Open via a local HTTP server. |
| `blueprint_dsl.md` | Aggregate-based hotel-booking example. |
| `blueprint_dsl_dcb.md` | Same model in DCB style — no aggregates, `reads [...]` on commands. |
| `blueprint_dsl_fanin.md` | Fan-in stress test (16 events → one read model). |
| `blueprint_sliceTests.md` | Canonical `sliceTests` reference (four patterns). |
| `<model>-slices/` | Per-slice spec markdown, produced by the `spec-slices` skill. |
| `skills/` | Claude Code skills: `event-model`, `add-slices`, `spec-slices`, `add-tests`, `validate-completeness`, `create-event-model`. Also installable as a plugin (`.claude-plugin/plugin.json`). |

## DSL kinds (eventModel)

Indented under a top-level `eventModel` block. The README has the full
grammar — this is the cheatsheet:

- `actor <Name>` — top swimlane.
- `aggregate <Name>` — bottom swimlane (omit in DCB models).
- `ui:<Actor> <id>["Label"] { fields }`
- `command <id>["Label"] [reads [<event>, ...]] { fields }` — `reads` is a
  DCB consistency directive, **not** a flow edge; it never participates in
  ranking, slice membership, or arrow drawing. Further branches go on
  following indented lines: `reads [<event>, ...] by <axis>`. An entry may
  carry a label, `<event>["Label"]`, which only supplies the tag's text.
  `spec-slices` writes one for each event a slice snippet names in `reads`
  without declaring it, so the snippet stays self-contained; the parent
  model leaves entries bare.
- `domainEvent[:<Aggregate>] <id>["Label"] { fields }` — unqualified events
  land in a synthesized `Events` lane below `Time`.
- `externalEvent <id>["Label"] { fields }` — placed in a synthesized
  `External` lane above all actor lanes (pale-yellow fill).
- `readModel <id>["Label"] { fields }`
- `automation:<Actor> <id>["Label"]`
- `slice <id>["Label"]` — followed by an indented block of `-->` edges
  whose referenced nodes are grouped into a dashed bounding box.
- Field types: `string`, `int`, `float`, `decimal`, `boolean`, `date`,
  `timestamp`, `UUID`.
- A field may carry a leading `*` — a **tag axis**, an independent handle a
  decision may scope its consistency boundary to. Events carry zero to N and
  they never compose into a key; all composition is command-side, in a `by`
  clause. On a `readModel`, `*` is the row key and multiple `*` DO compose.
  A command's boundary is an OR of branches, one per `reads` clause. `by` is
  derived only when exactly one axis is common to the command and every event
  in the branch — ambiguity is an error, never a guess. Reading an event on an
  axis it does not declare matches nothing, which is the failure mode the
  validator exists to catch.

Canonical flow pattern: `ui → command → domainEvent → readModel → (ui | automation)`.

## DSL kinds (sliceTests)

Each test is one Given / When / Then card. Items inside reuse the
`eventModel` visual vocabulary plus two sliceTests-only kinds:

- `domainEvent`, `externalEvent`, `command`, `readModel`, `automation`,
  `ui` — same colors and shapes as `eventModel`.
- `none ["<message>"]` — **sliceTests only.** An expected **empty result**: the
  query the slice describes matched nothing. Not a rejection — nothing failed,
  there is just nothing to show — so it is a distinct kind from `error` and
  renders neutral grey, dashed (`#f1f5f9` fill / `#94a3b8` stroke). It exists
  for View slices, whose most interesting case is usually the empty one: a
  room-availability search past the seeded horizon must return no rooms, and
  the naive query ("no unavailable row exists") returns every room instead.
  In a View test the `when` block holds a `ui` carrying the search criteria as
  example values, not a command — there is no command under test.
- `error [<code>]["<message>"]` — **sliceTests only.** An expected rejection
  outcome inside a `then` block. Renders as a red box (`#f87171` fill /
  `#7f1d1d` stroke, matching the 400/900 palette pattern). When the slice is
  code-generated, each `error[...]` maps to throwing the target framework's
  domain exception with the message string used verbatim. The optional code is
  all-hyphen lowercase (`guest-already-registered`); it is what a client
  branches on and what the exception type derives from
  (`GuestAlreadyRegistered`), which keeps the message free to reword or
  translate without breaking callers.
- `clock ["<label>"] { date: date = <value> }` — **sliceTests only.** The time a
  test runs at, inside a `given` block, e.g. `clock["Today"] { date: date =
  2026-09-10 }`. For a decision that depends on the current date or time, which
  no event carries and the command doesn't supply (Check-in refusing a guest
  before their stay begins). It is a precondition, not a recorded fact, so it is
  not an event and renders in its own violet (`#ddd6fe` fill / `#4c1d95`
  stroke). Code generation reads it as the clock the decision is given, which
  keeps the decision a pure function of its inputs. When the time of day
  matters, state it as a timestamp instead: `clock["Now"] { time: timestamp =
  2026-09-12T11:00:00Z }` (the automatic check-out's 11:00 deadline).
- `response ["<label>"] { fields }` — **sliceTests only.** The reply an outside
  request/reply service gives a decision, inside a `given` block, e.g.
  `response["Authorize Hold"] { approved: boolean = true, authorizationId:
  string = "auth-001" }`. For a command that calls a service while it decides
  (Book Room asking the payment gateway to authorize a hold), or an automation
  that calls one before issuing its command (the Folio Mailer sending the folio
  through the email gateway). Like `clock`, it
  is an input the decision is given, not a recorded fact, so it is not an event
  and renders in its own cyan (`#a5f3fc` fill / `#155e75` stroke). Code
  generation reads it as a stub of the service, which keeps the decision
  testable without the real one. A test with no `response` for a call means
  the decision did not make that call.

Data-section fields support one **sliceTests-only** extension over `eventModel`:
an optional example value, `field: type = value` (e.g. `checkIn: date =
2026-08-12`). It renders value-forward — `field = value` when an example is
present, `field: type` otherwise — makes each test case concrete, and feeds
code generation as a fixture. The value is the raw text after `=`; it's
optional, so type-only fields still parse. `error[...]`, `none[...]`,
`clock[...]` and `response[...]` are the only constructs truly exclusive to sliceTests; example values are a superset of
the shared data-section syntax.

`then` may contain a mix of emitted events, read-model states, errors, and — for
a View slice's query — a `none[...]` empty result.

A `then` block's items are the complete set of outcomes: anything not listed did
not happen. So a `then` with no items asserts that **nothing was emitted and
nothing failed** — the shape of an idempotent no-op (a repeated tick, a command
whose work is already done, an automation with nothing to act on). Use it for
Command, Automation and Translation tests; keep `none[...]` for a View's empty
result, which is an answer the screen shows and carries its message. This
completeness is item-level only: inside an item, an omitted field still means
"don't care", so omission cannot assert that a field is empty.

## Conventions

- Element ids are lowercase/snake_case; human-readable text goes in the
  `["..."]` label.
- DSL files are markdown — DSL lives inside a fenced ```mermaid block whose
  first content line is `eventModel` or `sliceTests`. The renderers tolerate
  either raw DSL or markdown wrappers, so any examples shown here are the
  body of the fence.
- Slice spec files (`<model>-slices/*.md`) have three sections: `## Model`
  (mechanically derived — refreshed by `spec-slices` on re-run), `## Description`
  (user prose), `## Tests` (user-authored `sliceTests` DSL). Description
  and Tests are user-owned and must round-trip unchanged.
- A slice whose command or automation calls an outside request/reply service
  (a payment gateway, an email gateway) adds an optional `## Services` section
  between Description and Tests. The event model never shows these calls; this
  section is where a code generator learns of them. It holds one ```yaml block:
  `calls:`, each with `name`, `service`, `caller` (the element id that makes the
  call), `when` (prose: the condition and what each reply leads to), and
  `request` / `reply` maps of `field: type` using the DSL's field types. Every
  `response["<name>"]` in that spec's Tests must name a call declared here, with
  fields from its `reply`. A generator emits one interface per service and one
  method per call, injected into the caller; the tests' responses become stubs.
  Services is user-owned and round-trips unchanged, like Description.

## Working in this repo

- **No JS build step.** The renderers ship as plain ES modules; the demo
  pages load `d3`/`mermaid` from a CDN. To run demos locally:
  `python3 -m http.server 8000` then open `model-viewer.html`.
- **JS tests don't exist.** When changing parser regexes or layout, sanity-
  check via a quick Node one-liner against the regex or by opening the
  viewer against the relevant `blueprint_*.md`.

## Notes for skill changes

- `spec-slices` writes per-slice spec files from a parsed `eventModel`. Its
  template lives at `skills/spec-slices/template.md`; editing the template
  affects newly-stamped files only — existing user content is never
  retroactively rewritten.
- A **View slice is one read model plus every event that feeds it**, plus its
  `readModel → ui` consumers — never one slice per incoming event. A projection
  is a fold over all its inputs, so a per-event slice cannot state its own
  behaviour without Givens from sibling slices it declares no relation to. The
  slice is the unit of **specification**; the generated handler is the unit of
  **regeneration**, and one View slice may emit many independently-regenerable
  handlers. `readModel → automation` stays with the Automation slice.
- `add-slices` rewrites the slice declarations in an `eventModel` block;
  it strips existing slices first to stay idempotent. It ignores `reads`.
  It also **classifies** each slice against the four canonical patterns —
  Command, View, Automation, Translation — with `externalEvent` as the sole
  discriminator between the last two, since they are structurally identical.
  Slice boundaries are chosen by blast radius: **a slice is the smallest set
  of edges that must change together**. That's why the events feeding an
  automation's view are a separate View slice from the automation that reads
  it — but the split stops there, per the View rule above: all of a read
  model's feeding events stay in one slice.
- The pattern is a **derived fact**: never written into the DSL (an author
  could assert something the edges contradict), recorded instead in each
  slice spec's `## Model` section by `spec-slices`, which overwrites it on
  every run.
- The grammar of `sliceTests` is enforced by a regex in `slice-tests.js`
  (`parseSliceTests`). When adding a new item kind, update both the regex
  AND `ITEM_STYLES`, AND mention it in the grammar comment at the top of
  the file AND in the README's "Slice Tests" section AND in this file.
