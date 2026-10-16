# Extend Booking Window

<!-- slice id: extend_booking_window -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** Translation `[abbreviated]`

```mermaid
eventModel
	externalEvent weekElapsed["Week Elapsed"] {
		occurredAt: date
	}
	command extendBookingWindow["Extend Booking Window"] {
		weekOf: date
	}
		reads [bookingWindowExtended] by weekOf
	domainEvent bookingWindowExtended["Booking Window Extended"] {
		*weekOf: date
		requiredThrough: date
	}
	slice extend_booking_window["Extend Booking Window"]
		weekElapsed-->extendBookingWindow
		extendBookingWindow-->bookingWindowExtended
```

## Description

Once a week, a clock outside the domain reports `Week Elapsed`. The hotel keeps a rolling booking window: from the current week forward, 180 days ahead. Each new week extends it.

`weekOf` is the Monday of the ISO week that contains `occurredAt`, so every tick within one week names the same week. `requiredThrough` = `weekOf` + 180 days.

`Extend Booking Window` reads `Booking Window Extended` by `weekOf`. If that week has already been extended, the tick is ignored: nothing is emitted and nothing fails. A clock that delivers twice is normal for an external feed. An older week arriving late is not refused here; the `Booking Window` read model keeps the latest week (see `track_booking_window`).

## Tests

```mermaid
sliceTests
	test["Extends the window for a new week"]
		when
			externalEvent["Week Elapsed"] {
				occurredAt: date = 2026-10-15
			}
		then
			domainEvent["Booking Window Extended"] {
				weekOf: date = 2026-10-12
				requiredThrough: date = 2027-04-10
			}

	test["A Monday tick names its own week"]
		when
			externalEvent["Week Elapsed"] {
				occurredAt: date = 2026-10-19
			}
		then
			domainEvent["Booking Window Extended"] {
				weekOf: date = 2026-10-19
				requiredThrough: date = 2027-04-17
			}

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
