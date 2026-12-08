# View Cleaning Schedule

<!-- slice id: view_cleaning_schedule -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** View

```mermaid
eventModel
	actor Manager
	domainEvent booked["Room Booked"] {
		*bookingId: UUID
		*roomNumber: int
		email: string
		checkIn: date
		checkOut: date
		cardToken: string
		nightlyRate: decimal
		totalCost: decimal
		holdAmount: decimal
		authorizationId: string
		bookedAt: timestamp
	}
	readModel cleaning_schedule["Cleaning Schedule"] {
		*bookingId: UUID
		roomNumber: int
		guestCheckOut: date
		cleaningStatus: string
	}
	ui:Manager maintenance_ui["Maintenance UI"] {
		roomNumber: int
		guestCheckOut: date
		cleaningStatus: string
		cleanedBy: string
	}
	domainEvent ready["Room Readied"] {
		*roomNumber: int
		cleanedBy: string
		readiedAt: timestamp
	}
	domainEvent checkedOut["Checked Out"] {
		*bookingId: UUID
		*roomNumber: int
		*email: string
		checkOut: date
		checkedOutAt: timestamp
	}
	slice view_cleaning_schedule["View Cleaning Schedule"]
		booked-->cleaning_schedule
		checkedOut-->cleaning_schedule
		ready-->cleaning_schedule
		cleaning_schedule-->maintenance_ui
```

## Description

The `Cleaning Schedule` is the housekeeping list: one cleaning job per booking, keyed by `bookingId`, for its room on the guest's checkout date (`guestCheckOut`, from the booking's `checkOut`). Two bookings of the same room are two jobs.

A job is `Scheduled` when the room is booked. It becomes `Needs cleaning` when that booking is `Checked Out`, and `Clean` when the room is next `Room Readied`. A `Room Readied` cleans only the room's jobs that need cleaning; it doesn't touch a job whose guest hasn't checked out yet. Jobs are listed by `guestCheckOut`, then `roomNumber`.

On the Maintenance UI, a Manager marks a room clean by entering their name as `cleanedBy` (see `ready_room`).

## Tests

```mermaid
sliceTests
	test["Schedules a job when a room is booked"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				checkOut: date = 2026-09-12
			}
		then
			readModel["Cleaning Schedule"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				guestCheckOut: date = 2026-09-12
				cleaningStatus: string = "Scheduled"
			}

	test["Needs cleaning once the guest checks out"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				checkOut: date = 2026-09-12
			}
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
			}
		then
			readModel["Cleaning Schedule"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				guestCheckOut: date = 2026-09-12
				cleaningStatus: string = "Needs cleaning"
			}

	test["Clean once the room is readied"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				checkOut: date = 2026-09-12
			}
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
			}
			domainEvent["Room Readied"] {
				roomNumber: int = 101
			}
		then
			readModel["Cleaning Schedule"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				guestCheckOut: date = 2026-09-12
				cleaningStatus: string = "Clean"
			}

	test["Readying doesn't clean a job whose guest hasn't left"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
			}
			domainEvent["Room Readied"] {
				roomNumber: int = 101
			}
		then
			readModel["Cleaning Schedule"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				cleaningStatus: string = "Scheduled"
			}

	test["Two bookings of a room are two jobs"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				checkOut: date = 2026-09-12
			}
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-002"
				roomNumber: int = 101
				checkOut: date = 2026-09-15
			}
		then
			readModel["Cleaning Schedule"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				guestCheckOut: date = 2026-09-12
				cleaningStatus: string = "Scheduled"
			}
			readModel["Cleaning Schedule"] {
				bookingId: UUID = "bk-002"
				roomNumber: int = 101
				guestCheckOut: date = 2026-09-15
				cleaningStatus: string = "Scheduled"
			}
```
