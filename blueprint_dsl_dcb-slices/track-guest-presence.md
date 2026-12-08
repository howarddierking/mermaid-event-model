# Track Guest Presence

<!-- slice id: track_guest_presence -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** View

```mermaid
eventModel
	domainEvent checkedIn["Checked In"] {
		*bookingId: UUID
		*email: string
		guestName: string
		roomNumber: int
		checkOut: date
		checkedInAt: timestamp
	}
	readModel guestRoster["Guest Roster"] {
		*bookingId: UUID
		email: string
		guestName: string
		roomNumber: int
		checkedInAt: timestamp
		checkOutBy: timestamp
		isPresent: boolean
	}
	domainEvent guestLeft["Guest Left Hotel"] {
		*email: string
		departedAt: timestamp
	}
	domainEvent guestArrived["Guest Arrived at Hotel"] {
		*email: string
		arrivedAt: timestamp
	}
	domainEvent checkedOut["Checked Out"] {
		*bookingId: UUID
		*roomNumber: int
		*email: string
		checkOut: date
		checkedOutAt: timestamp
	}
	slice track_guest_presence["Track Guest Presence"]
		checkedIn-->guestRoster
		guestLeft-->guestRoster
		guestArrived-->guestRoster
		checkedOut-->guestRoster
```

## Description

The `Guest Roster` lists who is staying at the hotel: one row per checked-in booking, keyed by `bookingId`, with the guest's `email`, `guestName` and `roomNumber`, and whether they are at the hotel (`isPresent`). It is the todo list for the Check-out Automation (see `check_out_automation`).

A row is added when a booking is `Checked In`. The guest is at the hotel, since they checked in at the front desk. `checkOutBy` is when the guest is expected to have checked out: the hotel's checkout time, 10:00 in the hotel's time zone, on the booking's `checkOut` date. The tests take that zone to be UTC. `Guest Left Hotel` marks the guest away and `Guest Arrived at Hotel` marks them back. Both are matched by `email`, so they apply to every row of that guest. `Checked Out` removes the booking's row.

## Tests

```mermaid
sliceTests
	test["Lists a guest when they check in"]
		given
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				guestName: string = "Ada Lovelace"
				roomNumber: int = 101
				checkOut: date = 2026-09-12
				checkedInAt: timestamp = 2026-09-10T15:00:00Z
			}
		then
			readModel["Guest Roster"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				guestName: string = "Ada Lovelace"
				roomNumber: int = 101
				checkedInAt: timestamp = 2026-09-10T15:00:00Z
				checkOutBy: timestamp = 2026-09-12T10:00:00Z
				isPresent: boolean = true
			}

	test["Marks a guest away when they leave"]
		given
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				roomNumber: int = 101
				checkOut: date = 2026-09-12
			}
			domainEvent["Guest Left Hotel"] {
				email: string = "ada@example.com"
			}
		then
			readModel["Guest Roster"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				roomNumber: int = 101
				checkOutBy: timestamp = 2026-09-12T10:00:00Z
				isPresent: boolean = false
			}

	test["Marks a guest back when they return"]
		given
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				roomNumber: int = 101
				checkOut: date = 2026-09-12
			}
			domainEvent["Guest Left Hotel"] {
				email: string = "ada@example.com"
			}
			domainEvent["Guest Arrived at Hotel"] {
				email: string = "ada@example.com"
			}
		then
			readModel["Guest Roster"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				roomNumber: int = 101
				checkOutBy: timestamp = 2026-09-12T10:00:00Z
				isPresent: boolean = true
			}

	test["Removes a booking once it is checked out"]
		given
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				roomNumber: int = 101
				checkOut: date = 2026-09-12
			}
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then
			none["No guests are checked in"]

	test["A guest's departure applies to each of their bookings"]
		given
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				roomNumber: int = 101
				checkOut: date = 2026-09-12
			}
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-002"
				email: string = "ada@example.com"
				roomNumber: int = 102
				checkOut: date = 2026-09-12
			}
			domainEvent["Guest Left Hotel"] {
				email: string = "ada@example.com"
			}
		then
			readModel["Guest Roster"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				roomNumber: int = 101
				checkOutBy: timestamp = 2026-09-12T10:00:00Z
				isPresent: boolean = false
			}
			readModel["Guest Roster"] {
				bookingId: UUID = "bk-002"
				email: string = "ada@example.com"
				roomNumber: int = 102
				checkOutBy: timestamp = 2026-09-12T10:00:00Z
				isPresent: boolean = false
			}
```
