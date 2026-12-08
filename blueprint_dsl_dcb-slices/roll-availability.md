# Roll Availability

<!-- slice id: roll_availability -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** Automation

```mermaid
eventModel
	actor System
	readModel bookingWindow["Booking Window"] {
		weekOf: date
		requiredThrough: date
	}
	readModel horizon["Availability Horizon"] {
		*roomNumber: int
		roomType: string
		capacity: int
		nightlyRate: decimal
		seededThrough: date
	}
	automation:System availabilityMaintainer["Availability Maintainer"]
	command rollAvailability["Roll Availability"] {
		roomNumber: int
		roomType: string
		capacity: int
		nightlyRate: decimal
		fromNight: date
		throughNight: date
	}
		reads [roomAdded["Room Added"], availabilityRolled] by roomNumber
	domainEvent availabilityRolled["Availability Rolled"] {
		*roomNumber: int
		roomType: string
		capacity: int
		nightlyRate: decimal
		fromNight: date
		throughNight: date
		rolledAt: timestamp
	}
	slice roll_availability["Roll Availability"]
		horizon-->availabilityMaintainer
		bookingWindow-->availabilityMaintainer
		availabilityMaintainer-->rollAvailability
		rollAvailability-->availabilityRolled
```

## Description

The `Availability Maintainer` keeps every room seeded across the booking window. Whenever the `Booking Window` or the `Availability Horizon` changes, it finds each room that is behind the window — never seeded, or `seededThrough` earlier than the window's `requiredThrough` — and issues `Roll Availability` for it with the room's `roomType`, `capacity` and `nightlyRate`, `fromNight` = the window's `weekOf`, `throughNight` = the window's `requiredThrough`. A new week therefore re-rolls every room (which also trims the nights before the new week), and a newly added room is rolled as soon as there is a window. With no window yet, nothing is rolled.

`Roll Availability` reads the room's `Room Added` and `Availability Rolled` by `roomNumber`. A room that was never added is refused: `room-not-found`, the same code `Book Room` uses. If the room is already seeded through `throughNight`, nothing is emitted and nothing fails, so a repeated command is harmless. Otherwise it emits `Availability Rolled` with the command's fields and `rolledAt` (the time of the roll, assigned by the system).

## Tests

```mermaid
sliceTests
	test["Rolls a room's availability"]
		given
			domainEvent["Room Added"] {
				roomNumber: int = 101
				roomType: string = "Double"
				capacity: int = 2
				nightlyRate: decimal = 180.00
			}
		when
			command["Roll Availability"] {
				roomNumber: int = 101
				roomType: string = "Double"
				capacity: int = 2
				nightlyRate: decimal = 180.00
				fromNight: date = 2026-10-12
				throughNight: date = 2027-04-10
			}
		then
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				roomType: string = "Double"
				capacity: int = 2
				nightlyRate: decimal = 180.00
				fromNight: date = 2026-10-12
				throughNight: date = 2027-04-10
			}

	test["Refuses a room that was never added"]
		when
			command["Roll Availability"] {
				roomNumber: int = 101
				fromNight: date = 2026-10-12
				throughNight: date = 2027-04-10
			}
		then
			error room-not-found["No room with that number exists"]

	test["Does nothing when the room is already seeded that far"]
		given
			domainEvent["Room Added"] {
				roomNumber: int = 101
			}
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				fromNight: date = 2026-10-12
				throughNight: date = 2027-04-10
			}
		when
			command["Roll Availability"] {
				roomNumber: int = 101
				fromNight: date = 2026-10-12
				throughNight: date = 2027-04-10
			}
		then

	test["Rolls a room forward into a new week"]
		given
			domainEvent["Room Added"] {
				roomNumber: int = 101
			}
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				fromNight: date = 2026-10-12
				throughNight: date = 2027-04-10
			}
		when
			command["Roll Availability"] {
				roomNumber: int = 101
				fromNight: date = 2026-10-19
				throughNight: date = 2027-04-17
			}
		then
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				fromNight: date = 2026-10-19
				throughNight: date = 2027-04-17
			}

	test["Rolls a room that has never been seeded"]
		given
			readModel["Booking Window"] {
				weekOf: date = 2026-10-12
				requiredThrough: date = 2027-04-10
			}
			readModel["Availability Horizon"] {
				roomNumber: int = 101
				roomType: string = "Double"
				capacity: int = 2
				nightlyRate: decimal = 180.00
			}
		when
			automation["Availability Maintainer"]
		then
			command["Roll Availability"] {
				roomNumber: int = 101
				roomType: string = "Double"
				capacity: int = 2
				nightlyRate: decimal = 180.00
				fromNight: date = 2026-10-12
				throughNight: date = 2027-04-10
			}

	test["Leaves a room that is already seeded through the window"]
		given
			readModel["Booking Window"] {
				weekOf: date = 2026-10-12
				requiredThrough: date = 2027-04-10
			}
			readModel["Availability Horizon"] {
				roomNumber: int = 101
				seededThrough: date = 2027-04-10
			}
		when
			automation["Availability Maintainer"]
		then

	test["Rolls only the rooms behind a new week"]
		given
			readModel["Booking Window"] {
				weekOf: date = 2026-10-19
				requiredThrough: date = 2027-04-17
			}
			readModel["Availability Horizon"] {
				roomNumber: int = 101
				seededThrough: date = 2027-04-10
			}
			readModel["Availability Horizon"] {
				roomNumber: int = 102
				seededThrough: date = 2027-04-17
			}
		when
			automation["Availability Maintainer"]
		then
			command["Roll Availability"] {
				roomNumber: int = 101
				fromNight: date = 2026-10-19
				throughNight: date = 2027-04-17
			}

	test["Rolls nothing before there is a window"]
		given
			readModel["Availability Horizon"] {
				roomNumber: int = 101
			}
		when
			automation["Availability Maintainer"]
		then
```
