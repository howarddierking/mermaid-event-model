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
		roomNumber: int
	}
		reads [booked["Room Booked"], checkedIn] by bookingId
		reads [Registered] by email
		reads [checkedOut["Checked Out"], ready["Room Readied"]] by roomNumber
	domainEvent checkedIn["Checked In"] {
		*bookingId: UUID
		*email: string
		guestName: string
		roomNumber: int
		checkOut: date
		checkedInAt: timestamp
	}
	slice check_in["Check-in"]
		checkin_ui-->checkin
		checkin-->checkedIn
```

## Description

A Guest arriving at the hotel checks in with their `bookingId` and the `email` they booked with. On the Check-in Screen the guest types only those two. The screen fills in `roomNumber` from `Booking Lookup` for the `bookingId` entered, and shows `guestName` back once check-in succeeds.

`Check-in` has three consistency branches: the booking's `Room Booked` and `Checked In` by `bookingId`, the guest's `Registered` by `email`, and the room's `Checked Out` and `Room Readied` by `roomNumber`. All three axes are named explicitly in the `reads` clauses, so nothing is derived. Knowing the email the booking was made with is the guest's proof that the booking is theirs.

It refuses, checking in this order:

1. a `bookingId` that doesn't exist, an `email` that isn't the booking's email, or a `roomNumber` that isn't the booking's room (`booking-not-found`, the same answer for all three, so nobody learns that a booking exists without knowing its email),
2. a booking that has already been checked in (`already-checked-in`),
3. a check-in before the booking's `checkIn` date (`too-early-to-check-in`),
4. a check-in on or after the booking's `checkOut` date (`stay-ended`),
5. a room that has been checked out since it was last readied, so it is still being cleaned (`room-not-ready`). A room that has never been checked out needs no cleaning.

The dates are compared with today's date in the hotel's time zone, so a guest can check in on any night of the stay: from the `checkIn` date up to, but not including, the `checkOut` date. Tests state today with a `clock["Today"]` given.

On success it emits `Checked In` with the booking's `roomNumber` and `checkOut` date, the guest's name from `Registered` as `guestName`, and `checkedInAt` (the time of check-in, assigned by the system). The Check-in Screen then shows the guest their name and room number.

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
				roomNumber: int = 101
			}
		then
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				guestName: string = "Ada Lovelace"
				roomNumber: int = 101
				checkOut: date = 2026-09-12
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
				roomNumber: int = 101
			}
		then
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				guestName: string = "Ada Lovelace"
				roomNumber: int = 101
				checkOut: date = 2026-09-12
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
				roomNumber: int = 101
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
				roomNumber: int = 101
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
				roomNumber: int = 101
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
				roomNumber: int = 101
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
				roomNumber: int = 101
			}
		then
			error stay-ended["This stay has already ended"]

	test["Refuses a room number that isn't the booking's"]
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
				roomNumber: int = 102
			}
		then
			error booking-not-found["No booking matches that id and email"]

	test["Refuses a room still being cleaned"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-002"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-12
				checkOut: date = 2026-09-14
			}
			domainEvent["Registered"] {
				name: string = "Ada Lovelace"
				email: string = "ada@example.com"
			}
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
			}
			clock["Today"] {
				date: date = 2026-09-12
			}
		when
			command["Check-in"] {
				bookingId: UUID = "bk-002"
				email: string = "ada@example.com"
				roomNumber: int = 101
			}
		then
			error room-not-ready["This room is still being cleaned"]

	test["Checks in once the room has been cleaned"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-002"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-12
				checkOut: date = 2026-09-14
			}
			domainEvent["Registered"] {
				name: string = "Ada Lovelace"
				email: string = "ada@example.com"
			}
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
			}
			domainEvent["Room Readied"] {
				roomNumber: int = 101
			}
			clock["Today"] {
				date: date = 2026-09-12
			}
		when
			command["Check-in"] {
				bookingId: UUID = "bk-002"
				email: string = "ada@example.com"
				roomNumber: int = 101
			}
		then
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-002"
				email: string = "ada@example.com"
				guestName: string = "Ada Lovelace"
				roomNumber: int = 101
				checkOut: date = 2026-09-14
			}
```
