# View Room Inventory

<!-- slice id: view_room_inventory -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** View

```mermaid
eventModel
	actor Manager
	ui:Manager room_ui["Room Management"] {
		roomNumber: int
		floor: int
		roomType: string
		capacity: int
		nightlyRate: decimal
	}
	domainEvent roomAdded["Room Added"] {
		*roomNumber: int
		floor: int
		roomType: string
		capacity: int
		nightlyRate: decimal
	}
	readModel roomInventory["Room Inventory"] {
		*roomNumber: int
		floor: int
		roomType: string
		capacity: int
		nightlyRate: decimal
	}
	slice view_room_inventory["View Room Inventory"]
		roomAdded-->roomInventory
		roomInventory-->room_ui
```

## Description

A Manager sees every room in the hotel's inventory on the Room Management screen, beneath the form for adding one, so they can check what exists before adding a room and avoid a duplicate.

`Room Inventory` has one row per room, keyed by `roomNumber`, carrying the `floor`, `roomType`, `capacity` and `nightlyRate` that `Room Added` recorded. Rows are listed in `roomNumber` order. A room appears once its `Room Added` has been recorded. Bookings and availability do not affect this list: it is the inventory, not what is free.

## Tests

```mermaid
sliceTests
	test["Lists every room that has been added"]
		given
			domainEvent["Room Added"] {
				roomNumber: int = 101
				floor: int = 1
				roomType: string = "Double"
				capacity: int = 2
			}
			domainEvent["Room Added"] {
				roomNumber: int = 102
				floor: int = 1
				roomType: string = "Suite"
				capacity: int = 4
			}
		when
			ui["Room Management"]
		then
			readModel["Room Inventory"] {
				roomNumber: int = 101
				floor: int = 1
				roomType: string = "Double"
				capacity: int = 2
			}
			readModel["Room Inventory"] {
				roomNumber: int = 102
				floor: int = 1
				roomType: string = "Suite"
				capacity: int = 4
			}

	test["Lists rooms in room number order"]
		given
			domainEvent["Room Added"] {
				roomNumber: int = 205
			}
			domainEvent["Room Added"] {
				roomNumber: int = 101
			}
		when
			ui["Room Management"]
		then
			readModel["Room Inventory"] {
				roomNumber: int = 101
			}
			readModel["Room Inventory"] {
				roomNumber: int = 205
			}

	test["Lists nothing when no rooms have been added"]
		when
			ui["Room Management"]
		then
			none["No rooms have been added"]

	test["A booking does not remove a room from the inventory"]
		given
			domainEvent["Room Added"] {
				roomNumber: int = 101
			}
			domainEvent["Room Booked"] {
				roomNumber: int = 101
			}
		when
			ui["Room Management"]
		then
			readModel["Room Inventory"] {
				roomNumber: int = 101
			}
```
