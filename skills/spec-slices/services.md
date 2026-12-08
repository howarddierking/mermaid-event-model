# Service calls in a slice spec: the `## Services` section

This is the canonical definition. The README, CLAUDE.md and the `event-model`,
`add-tests` and `validate-completeness` skills summarise it and point here.

## What it is for

Some commands and automations call an outside **request/reply** service while they
work: Book Room asks a payment gateway to authorize a hold, and the Folio Mailer sends
an email through an email gateway. The event model never draws these calls. A call is
not an event (nobody records it), and drawing the service as an `externalEvent` would
claim the outside system tells us something on its own, which it doesn't.

So each call is declared in the slice's spec file instead, in a `## Services` section.
It is the one place a code generator learns that a call exists, what goes into it,
what comes back, and what each reply leads to.

Tell the two apart by **who starts it**:

| The outside system... | Model it as |
| --- | --- |
| tells us something on its own (a webhook, a feed, a clock tick) | an `externalEvent`, drawn in the model |
| answers a call that our command, automation or screen makes | a call in `## Services`, not drawn |

## Where it goes

In the slice spec file (`<model>-slices/<slice>.md`), between `## Description` and
`## Tests`. Only slices that call a service have one. It is user-owned, like the
Description: `spec-slices` never adds, rewrites or reorders it.

## Format

One fenced `yaml` block holding a `calls:` list:

```yaml
calls:
  - name: Authorize Hold
    service: Payment Gateway
    caller: bookRoom
    when: >-
      After every other check passes, for holdAmount. A reply with approved
      false refuses the booking with card-declined.
    request:
      cardToken: string
      amount: decimal
    reply:
      approved: boolean
      authorizationId: string
      declineReason: string
```

| Key | Meaning |
| --- | --- |
| `name` | The call's name, unique within the spec. `response["<name>"]` in the tests refers to it. |
| `service` | The outside service. Calls with the same `service` belong to one service interface, across all slices. |
| `caller` | The id of the element that makes the call: a `command`, an `automation`, or a `ui` (for a call made from the user's browser, such as card tokenization). It must be an element of this slice. |
| `when` | Prose: the condition under which the call is made, and what each kind of reply leads to (an event, a refusal and its code, nothing). |
| `request` | `field: type` pairs sent to the service. |
| `reply` | `field: type` pairs the service returns. |

Field types are the DSL's: `string`, `int`, `float`, `decimal`, `boolean`, `date`,
`timestamp`, `UUID`.

## Rules

1. Every `response["<name>"]` in the spec's tests names a call declared here, and uses
   only fields from that call's `reply`, with the declared types.
2. A test that reaches a call carries a `response` for it. A test that stops before a
   call carries none, and that omission asserts the call wasn't made.
3. Every `caller` is an element of this slice.
4. A value that enters the model from a service reply (`authorizationId`,
   `messageId`, `cardToken`) is sourced by the call that returns it. Completeness
   checks treat a declared reply field as a source, and a field whose only possible
   origin is an outside service, with no call declared, as a gap.

## How a code generator reads it

- One interface per `service`, with one method per call: `name` as the method,
  `request` as its parameters, `reply` as its result.
- The `caller` gets the interface as a dependency. For a command, the reply is an
  input to the decision, the same way `clock` is, so the decision stays a function of
  its inputs.
- In generated tests, each `response[...]` becomes a stub of that method returning the
  stated reply.
