# Check Out

<!-- slice id: check_out -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** Command

```mermaid
eventModel
	actor Guest
	domainEvent checkedOut["Checked Out"] {
		*bookingId: UUID
		*roomNumber: int
		*email: string
		checkOut: date
		checkedOutAt: timestamp
	}
	ui:Guest checkout_ui["Check-out Screen"] {
		bookingId: UUID
		email: string
	}
	command checkOut["Check Out"] {
		bookingId: UUID
		email: string
	}
		reads [booked["Room Booked"], checkedIn["Checked In"], checkedOut] by bookingId
	slice check_out["Check Out"]
		checkout_ui-->checkOut
		checkOut-->checkedOut
```

## Description

A Guest checks out on the Check-out Screen by entering their `bookingId` and the `email` they booked with, the same proof `Check-in` asks for. They may check out at any time during the stay, including before the booking's `checkOut` date. That is an early checkout.

`Check Out` reads the booking's `Room Booked`, `Checked In` and `Checked Out` by `bookingId`. The axis is named explicitly, so nothing is derived.

It refuses, checking in this order:

1. a `bookingId` that doesn't exist, or an `email` that isn't the booking's email (`booking-not-found`, the same answer for both, as in `Check-in`),
2. a booking that hasn't been checked in (`not-checked-in`),
3. a booking that has already been checked out (`already-checked-out`).

Otherwise it emits `Checked Out` with the booking's `roomNumber`, `email` and `checkOut` date, and `checkedOutAt`, the time of checkout from the clock the decision is given. Tests state it with a `clock["Now"]` given.

`Checked Out` carries the booking's `checkOut` date so that an early checkout gives back the nights the guest no longer needs: `Room Availability` frees them (see `view_room_availability`). Like any checkout, it also puts the booking's job on the `Cleaning Schedule` to *Needs cleaning*, and `Check-in` refuses the room until it is readied.

## Tests

```mermaid
sliceTests
	test["Checks out a guest on their check-out day"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				roomNumber: int = 101
				checkOut: date = 2026-09-12
			}
			clock["Now"] {
				time: timestamp = 2026-09-12T09:15:00Z
			}
		when
			command["Check Out"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkOut: date = 2026-09-12
				checkedOutAt: timestamp = 2026-09-12T09:15:00Z
			}

	test["Checks out a guest before their stay ends"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-14
			}
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				roomNumber: int = 101
				checkOut: date = 2026-09-14
			}
			clock["Now"] {
				time: timestamp = 2026-09-11T08:00:00Z
			}
		when
			command["Check Out"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkOut: date = 2026-09-14
				checkedOutAt: timestamp = 2026-09-11T08:00:00Z
			}

	test["Refuses a booking that doesn't exist"]
		when
			command["Check Out"] {
				bookingId: UUID = "bk-404"
				email: string = "ada@example.com"
			}
		then
			error booking-not-found["No booking matches that id and email"]

	test["Refuses an email that isn't the booking's"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				roomNumber: int = 101
				checkOut: date = 2026-09-12
			}
		when
			command["Check Out"] {
				bookingId: UUID = "bk-001"
				email: string = "grace@example.com"
			}
		then
			error booking-not-found["No booking matches that id and email"]

	test["Refuses a booking that hasn't been checked in"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
		when
			command["Check Out"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then
			error not-checked-in["This booking has not been checked in"]

	test["Refuses a booking already checked out"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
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
		when
			command["Check Out"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then
			error already-checked-out["This booking has already been checked out"]
```
