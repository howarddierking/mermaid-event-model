# Track Availability Horizon

<!-- slice id: track_availability_horizon -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** View

```mermaid
eventModel
	domainEvent roomAdded["Room Added"] {
		*roomNumber: int
		floor: int
		roomType: string
		capacity: int
		nightlyRate: decimal
	}
	readModel horizon["Availability Horizon"] {
		*roomNumber: int
		roomType: string
		capacity: int
		nightlyRate: decimal
		seededThrough: date
	}
	domainEvent availabilityRolled["Availability Rolled"] {
		*roomNumber: int
		roomType: string
		capacity: int
		nightlyRate: decimal
		fromNight: date
		throughNight: date
		rolledAt: timestamp
	}
	slice track_availability_horizon["Track Availability Horizon"]
		roomAdded-->horizon
		availabilityRolled-->horizon
```

## Description

`Availability Horizon` has one row per room, keyed by `roomNumber`, carrying the `roomType`, `capacity` and `nightlyRate` from `Room Added` and `seededThrough`: the last night the room's availability has been seeded through. A room that has just been added has no `seededThrough` yet. Each `Availability Rolled` for the room sets `seededThrough` to its `throughNight`, if that is later than the current value.

## Tests

```mermaid
sliceTests
	test["A new room has not been seeded"]
		given
			domainEvent["Room Added"] {
				roomNumber: int = 101
				roomType: string = "Double"
				capacity: int = 2
			}
		then
			readModel["Availability Horizon"] {
				roomNumber: int = 101
				roomType: string = "Double"
				capacity: int = 2
			}

	test["A roll records how far the room is seeded"]
		given
			domainEvent["Room Added"] {
				roomNumber: int = 101
			}
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				fromNight: date = 2026-10-12
				throughNight: date = 2027-04-10
			}
		then
			readModel["Availability Horizon"] {
				roomNumber: int = 101
				seededThrough: date = 2027-04-10
			}

	test["A later roll extends it"]
		given
			domainEvent["Room Added"] {
				roomNumber: int = 101
			}
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				throughNight: date = 2027-04-10
			}
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				throughNight: date = 2027-04-17
			}
		then
			readModel["Availability Horizon"] {
				roomNumber: int = 101
				seededThrough: date = 2027-04-17
			}
```
