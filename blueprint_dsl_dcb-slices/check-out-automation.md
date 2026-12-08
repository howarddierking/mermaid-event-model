# Check-out Automation

<!-- slice id: check_out_automation -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** Automation

```mermaid
eventModel
	actor System
	readModel guestRoster["Guest Roster"] {
		*bookingId: UUID
		email: string
		guestName: string
		roomNumber: int
		checkedInAt: timestamp
		checkOutBy: timestamp
		isPresent: boolean
	}
	automation:System checkOutAutomation["Check-out Automation"]
	command checkOutDeparted["Check Out Departed Guest"] {
		bookingId: UUID
		email: string
	}
		reads [checkedIn["Checked In"], checkedOut] by bookingId
		reads [checkedIn["Checked In"], guestLeft["Guest Left Hotel"], guestArrived["Guest Arrived at Hotel"]] by email
	domainEvent checkedOut["Checked Out"] {
		*bookingId: UUID
		*roomNumber: int
		*email: string
		checkOut: date
		checkedOutAt: timestamp
	}
	slice check_out_automation["Check-out Automation"]
		guestRoster-->checkOutAutomation
		checkOutAutomation-->checkOutDeparted
		checkOutDeparted-->checkedOut
```

## Description

The Check-out Automation checks out guests who have left once their stay is over. Its todo list is the `Guest Roster`: a row is due when the guest is away (`isPresent` is false) and it is at least an hour past the row's `checkOutBy`. The hotel's checkout time is 10:00, so a row becomes due at 11:00 on the `checkOut` date. For each row that is due, it issues `Check Out Departed Guest` with the row's `bookingId` and `email`.

The automation looks at a row at two moments: when the row changes, and an hour after the row's `checkOutBy`. No other event says that the deadline has come, and none is needed, because the row carries `checkOutBy`. An implementation can set a timer for each row instead of polling. Both moments matter. A guest who walks out at 14:00 on their checkout date changes their row after the deadline, and is checked out then. A guest who left at 09:00, or the night before, is already away when 11:00 arrives, and is checked out at 11:00. A guest still at the hotel at 11:00 stays checked in until they leave. A guest can always check out themselves on the Check-out Screen (see `check_out`).

`Check Out Departed Guest` decides from the events, not from the roster, because the guest may have come back after the roster was read. It reads the booking's `Checked In` and `Checked Out` by `bookingId`, and the guest's `Checked In`, `Guest Left Hotel` and `Guest Arrived at Hotel` by `email`. Where the guest is follows the rule `hotel_proximity_translator` uses: checking in starts them at the hotel, then their latest `Guest Left Hotel` or `Guest Arrived at Hotel` says where they are. The deadline is the `checkOut` date from `Checked In` at 11:00 in the hotel's time zone. The tests take that zone to be UTC and state the current time with a `clock["Now"]` given.

It refuses a booking that was never checked in (`not-checked-in`, the same code `Check Out` uses). That only happens on a direct call, since the roster lists only checked-in bookings. In three other cases nothing is emitted and nothing fails, because an automation that repeats itself or races the guest is normal: the booking is already checked out, the guest is at the hotel, or it isn't 11:00 on the `checkOut` date yet. Otherwise it emits `Checked Out` with the `roomNumber` and `checkOut` from `Checked In`, the `email`, and `checkedOutAt`, the current time.

Checkout time is fixed configuration for now. An extended checkout for some guests would arrive as a new event on the booking. Both the roster's `checkOutBy` and this command would read it.

## Tests

```mermaid
sliceTests
	test["Checks out a guest who is away an hour after checkout time"]
		given
			readModel["Guest Roster"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				checkOutBy: timestamp = 2026-09-12T10:00:00Z
				isPresent: boolean = false
			}
			clock["Now"] {
				time: timestamp = 2026-09-12T11:00:00Z
			}
		when
			automation["Check-out Automation"]
		then
			command["Check Out Departed Guest"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}

	test["Leaves a guest who is still at the hotel"]
		given
			readModel["Guest Roster"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				checkOutBy: timestamp = 2026-09-12T10:00:00Z
				isPresent: boolean = true
			}
			clock["Now"] {
				time: timestamp = 2026-09-12T11:30:00Z
			}
		when
			automation["Check-out Automation"]
		then

	test["Leaves an away guest until an hour after checkout time"]
		given
			readModel["Guest Roster"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				checkOutBy: timestamp = 2026-09-12T10:00:00Z
				isPresent: boolean = false
			}
			clock["Now"] {
				time: timestamp = 2026-09-12T10:59:00Z
			}
		when
			automation["Check-out Automation"]
		then

	test["Checks out a departed guest"]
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
			clock["Now"] {
				time: timestamp = 2026-09-12T11:00:00Z
			}
		when
			command["Check Out Departed Guest"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkOut: date = 2026-09-12
				checkedOutAt: timestamp = 2026-09-12T11:00:00Z
			}

	test["Does nothing when the guest has come back"]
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
			clock["Now"] {
				time: timestamp = 2026-09-12T11:30:00Z
			}
		when
			command["Check Out Departed Guest"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then

	test["Does nothing before the deadline"]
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
			clock["Now"] {
				time: timestamp = 2026-09-12T10:59:00Z
			}
		when
			command["Check Out Departed Guest"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then

	test["Does nothing for a guest away before the last day"]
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
			clock["Now"] {
				time: timestamp = 2026-09-11T11:30:00Z
			}
		when
			command["Check Out Departed Guest"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then

	test["Does nothing for a booking already checked out"]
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
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
			clock["Now"] {
				time: timestamp = 2026-09-12T11:30:00Z
			}
		when
			command["Check Out Departed Guest"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then

	test["Refuses a booking that was never checked in"]
		given
			clock["Now"] {
				time: timestamp = 2026-09-12T11:30:00Z
			}
		when
			command["Check Out Departed Guest"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then
			error not-checked-in["This booking has not been checked in"]
```
