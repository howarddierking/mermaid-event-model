# Track Booking Window

<!-- slice id: track_booking_window -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** View

```mermaid
eventModel
	domainEvent bookingWindowExtended["Booking Window Extended"] {
		*weekOf: date
		requiredThrough: date
	}
	readModel bookingWindow["Booking Window"] {
		weekOf: date
		requiredThrough: date
	}
	slice track_booking_window["Track Booking Window"]
		bookingWindowExtended-->bookingWindow
```

## Description

`Booking Window` holds the current booking window: the `weekOf` and `requiredThrough` of the latest week extended. It has a single value, not a row per week. It never moves backwards: an extension for an older week than the one it holds is ignored. Until the first extension there is no window.

## Tests

```mermaid
sliceTests
	test["Holds the week that was extended"]
		given
			domainEvent["Booking Window Extended"] {
				weekOf: date = 2026-10-12
				requiredThrough: date = 2027-04-10
			}
		then
			readModel["Booking Window"] {
				weekOf: date = 2026-10-12
				requiredThrough: date = 2027-04-10
			}

	test["Moves forward with each new week"]
		given
			domainEvent["Booking Window Extended"] {
				weekOf: date = 2026-10-12
				requiredThrough: date = 2027-04-10
			}
			domainEvent["Booking Window Extended"] {
				weekOf: date = 2026-10-19
				requiredThrough: date = 2027-04-17
			}
		then
			readModel["Booking Window"] {
				weekOf: date = 2026-10-19
				requiredThrough: date = 2027-04-17
			}

	test["Never moves backwards"]
		given
			domainEvent["Booking Window Extended"] {
				weekOf: date = 2026-10-19
				requiredThrough: date = 2027-04-17
			}
			domainEvent["Booking Window Extended"] {
				weekOf: date = 2026-10-12
				requiredThrough: date = 2027-04-10
			}
		then
			readModel["Booking Window"] {
				weekOf: date = 2026-10-19
				requiredThrough: date = 2027-04-17
			}

	test["No window before the first week"]
		then
			none["No booking window yet"]
```
