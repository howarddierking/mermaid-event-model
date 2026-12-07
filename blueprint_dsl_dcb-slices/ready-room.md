# Ready Room

<!-- slice id: ready_room -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** Command

```mermaid
eventModel
	actor Manager
	ui:Manager maintenance_ui["Maintenance UI"] {
		roomNumber: int
		guestCheckOut: date
		cleaningStatus: string
		cleanedBy: string
	}
	command readyRoom["Ready Room"] {
		roomNumber: int
		cleanedBy: string
	}
		reads [roomAdded["Room Added"], checkedOut["Checked Out"], ready] by roomNumber
	domainEvent ready["Room Readied"] {
		*roomNumber: int
		cleanedBy: string
		readiedAt: timestamp
	}
	slice ready_room["Ready Room"]
		maintenance_ui-->readyRoom
		readyRoom-->ready
```

## Description

A Manager marks a room clean from the Maintenance UI, giving their name as `cleanedBy`. `Ready Room` reads the room's `Room Added`, `Checked Out` and `Room Readied` by `roomNumber`; the axis is named explicitly, so nothing is derived.

It refuses:

- a room that was never added (`room-not-found`),
- a room with nothing to clean, meaning never checked out, or not checked out since it was last readied (`room-already-clean`). This stops a readying that comes before the checkout it was meant to follow.

Otherwise it emits `Room Readied` with `cleanedBy` and `readiedAt` (the time, assigned by the system).

## Tests

```mermaid
sliceTests
	test["Readies a room after a checkout"]
		given
			domainEvent["Room Added"] {
				roomNumber: int = 101
			}
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
			}
		when
			command["Ready Room"] {
				roomNumber: int = 101
				cleanedBy: string = "Sam"
			}
		then
			domainEvent["Room Readied"] {
				roomNumber: int = 101
				cleanedBy: string = "Sam"
			}

	test["Refuses a room that was never added"]
		when
			command["Ready Room"] {
				roomNumber: int = 101
				cleanedBy: string = "Sam"
			}
		then
			error room-not-found["No room with that number exists"]

	test["Refuses a room that hasn't been checked out"]
		given
			domainEvent["Room Added"] {
				roomNumber: int = 101
			}
		when
			command["Ready Room"] {
				roomNumber: int = 101
				cleanedBy: string = "Sam"
			}
		then
			error room-already-clean["This room has nothing to clean"]

	test["Refuses a room already readied since its last checkout"]
		given
			domainEvent["Room Added"] {
				roomNumber: int = 101
			}
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
			}
			domainEvent["Room Readied"] {
				roomNumber: int = 101
			}
		when
			command["Ready Room"] {
				roomNumber: int = 101
				cleanedBy: string = "Sam"
			}
		then
			error room-already-clean["This room has nothing to clean"]

	test["Readies again after a later checkout"]
		given
			domainEvent["Room Added"] {
				roomNumber: int = 101
			}
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
			}
			domainEvent["Room Readied"] {
				roomNumber: int = 101
			}
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-002"
				roomNumber: int = 101
			}
		when
			command["Ready Room"] {
				roomNumber: int = 101
				cleanedBy: string = "Sam"
			}
		then
			domainEvent["Room Readied"] {
				roomNumber: int = 101
				cleanedBy: string = "Sam"
			}
```
