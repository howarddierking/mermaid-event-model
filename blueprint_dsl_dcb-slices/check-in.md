# Check-in

<!-- slice id: check_in -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** Command

```mermaid
eventModel
	actor Guest
	ui:Guest checkin_ui["Check-in Screen"] {
		bookingId: UUID
		email: string
		guestName: string
		roomNumber: int
	}
	command checkin["Check-in"] {
		bookingId: UUID
		email: string
	}
		reads [booked, checkedIn] by bookingId
		reads [Registered] by email
	domainEvent checkedIn["Checked In"] {
		*bookingId: UUID
		*email: string
		guestName: string
		roomNumber: int
		checkedInAt: timestamp
	}
	slice check_in["Check-in"]
		checkin_ui-->checkin
		checkin-->checkedIn
```

## Description

A Guest arriving at the hotel checks in with their `bookingId` and the `email` they booked with. On the Check-in Screen the guest enters both; `guestName` and `roomNumber` are what the screen shows back once check-in succeeds.

`Check-in` has two consistency branches: the booking's `Room Booked` and `Checked In` by `bookingId`, and the guest's `Registered` by `email`. Both axes are named explicitly in the `reads` clauses, so nothing is derived. Knowing the email the booking was made with is the guest's proof that the booking is theirs.

It refuses:

- a `bookingId` that doesn't exist, or an `email` that isn't the booking's email (`booking-not-found`, the same answer for both, so nobody learns that a booking exists without knowing its email),
- a booking that has already been checked in (`already-checked-in`),
- a check-in before the booking's `checkIn` date (`too-early-to-check-in`),
- a check-in on or after the booking's `checkOut` date (`stay-ended`).

The dates are compared with today's date in the hotel's time zone, so a guest can check in on any night of the stay: from the `checkIn` date up to, but not including, the `checkOut` date. Tests state today with a `clock["Today"]` given.

On success it emits `Checked In` with the booking's `roomNumber`, the guest's name from `Registered` as `guestName`, and `checkedInAt` (the time of check-in, assigned by the system). The Check-in Screen then shows the guest their name and room number.

## Tests

```mermaid
sliceTests
	test["Checks in a guest on the first day of their stay"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
			domainEvent["Registered"] {
				name: string = "Ada Lovelace"
				email: string = "ada@example.com"
			}
			clock["Today"] {
				date: date = 2026-09-10
			}
		when
			command["Check-in"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				guestName: string = "Ada Lovelace"
				roomNumber: int = 101
			}

	test["Checks in on a later night of the stay"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
			domainEvent["Registered"] {
				name: string = "Ada Lovelace"
				email: string = "ada@example.com"
			}
			clock["Today"] {
				date: date = 2026-09-11
			}
		when
			command["Check-in"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				guestName: string = "Ada Lovelace"
				roomNumber: int = 101
			}

	test["Refuses a booking that doesn't exist"]
		given
			domainEvent["Registered"] {
				name: string = "Ada Lovelace"
				email: string = "ada@example.com"
			}
			clock["Today"] {
				date: date = 2026-09-10
			}
		when
			command["Check-in"] {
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
			domainEvent["Registered"] {
				name: string = "Ada Lovelace"
				email: string = "ada@example.com"
			}
			domainEvent["Registered"] {
				name: string = "Grace Hopper"
				email: string = "grace@example.com"
			}
			clock["Today"] {
				date: date = 2026-09-10
			}
		when
			command["Check-in"] {
				bookingId: UUID = "bk-001"
				email: string = "grace@example.com"
			}
		then
			error booking-not-found["No booking matches that id and email"]

	test["Refuses a second check-in"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
			domainEvent["Registered"] {
				name: string = "Ada Lovelace"
				email: string = "ada@example.com"
			}
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
			}
			clock["Today"] {
				date: date = 2026-09-10
			}
		when
			command["Check-in"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then
			error already-checked-in["This booking has already been checked in"]

	test["Refuses a check-in before the stay begins"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
			domainEvent["Registered"] {
				name: string = "Ada Lovelace"
				email: string = "ada@example.com"
			}
			clock["Today"] {
				date: date = 2026-09-09
			}
		when
			command["Check-in"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then
			error too-early-to-check-in["Check-in opens on the first day of the stay"]

	test["Refuses a check-in on the checkout day"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
			domainEvent["Registered"] {
				name: string = "Ada Lovelace"
				email: string = "ada@example.com"
			}
			clock["Today"] {
				date: date = 2026-09-12
			}
		when
			command["Check-in"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then
			error stay-ended["This stay has already ended"]
```
