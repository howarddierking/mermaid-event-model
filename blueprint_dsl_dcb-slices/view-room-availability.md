# View Room Availability

<!-- slice id: view_room_availability -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** View

```mermaid
eventModel
	actor Guest
	readModel avail["Room Availability"] {
		*roomNumber: int
		*night: date
		roomType: string
		capacity: int
		nightlyRate: decimal
		isAvailable: boolean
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
	ui:Guest booking_ui["Booking Screen"] {
		email: string
		roomNumber: int
		roomType: string
		capacity: int
		nightlyRate: decimal
		checkIn: date
		checkOut: date
	}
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
	domainEvent checkedOut["Checked Out"] {
		*bookingId: UUID
		*roomNumber: int
		*email: string
		checkOut: date
		checkedOutAt: timestamp
	}
	slice view_room_availability["View Room Availability"]
		availabilityRolled-->avail
		booked-->avail
		checkedOut-->avail
		avail-->booking_ui
```

## Description

A prospective Guest searches for a room to stay in, giving the criteria that matter to them: the stay dates (`checkIn`/`checkOut`), the `roomType` they want, and the `capacity` they need. `roomType` is a room type or `Any`, where `Any` means rooms of any type. The Booking Screen answers with the rooms that satisfy all of it. When nothing satisfies it — including when the requested dates fall outside the window the system has seeded — the screen tells them no rooms are available rather than showing a partial or misleading list.

Two searches are refused as invalid rather than answered: a stay whose `checkOut` is on or before its `checkIn` (a stay is at least one night), and a search with no `roomType`. Neither is an empty result. Nothing failed to match; the question itself is malformed. A blank `roomType` does not mean `Any`. `Any` is an explicit choice, which is why `Add Room` refuses a room type that reads the same.

`Room Availability` is keyed by **(`roomNumber`, `night`)**: one row per room per night, carrying that room's `roomType`, `capacity` and `nightlyRate` alongside `isAvailable`. The Booking Screen shows each offered room's `nightlyRate`, so the guest sees the price before booking. Availability is a property of a room *on a night*, not of a room, which is why the row is grained this way and why `isAvailable` is meaningful at all.

**`night` is the one key in the model that no event carries.** Every other read model takes its row key straight from a field on its events (`bookingId`, `roomNumber`, `email`). No event has a `night` field. The projection makes the rows by expanding a date range into one row per night: `Availability Rolled`'s `fromNight..throughNight`, inclusive, creates a room's rows. `Room Booked`'s `checkIn..checkOut`, excluding `checkOut`, finds the rows a booking occupies. `Checked Out` finds the rows to free from the day of `checkedOutAt` up to the booking's `checkOut`. Anything reading this model, a person or a code generator, should look for those ranges rather than a `night` field.

Three events maintain it. `Availability Rolled` seeds a room's nights across `[fromNight, throughNight]`, inclusive at both ends, so the night of `throughNight` is itself available. Each roll also removes that room's nights before `fromNight`, which becomes the new start of the room's calendar; `Room Booked` flips the nights a booking occupies to unavailable. A booking of 10th→12th occupies the nights of the 10th and 11th — **the checkout day is free**, and someone else may arrive that day. `Checked Out` gives back the nights a guest who leaves early no longer needs: from the night of the day they checked out (the date of `checkedOutAt` in the hotel's time zone, taken as UTC in the tests) up to, but not including, the booking's `checkOut`. A checkout on or after the `checkOut` date frees nothing, and the nights already stayed stay occupied. The freed room still has to be cleaned before anyone can check in to it, which `Check-in` enforces.

The query rule is the part most easily implemented backwards, so state it plainly:

> A room qualifies when the count of its `isAvailable` rows in `[checkIn, checkOut)` **equals the number of nights requested**, counting only nights on or after today.

Written the obvious way instead — "no unavailable row exists for those nights" — a search for dates the system has no rows for at all matches *every* room rather than none. That single inversion is what makes the horizon hold here: rows exist only through the booking window, so a stay beyond it has no rows to count, falls short of the requested night count, and matches nothing. A stay that *straddles* the window's edge fails the same way, with no special case.

**Past nights are never offered.** Rolls start on the Monday of the current week (the window's `weekOf`), so the nights between that Monday and yesterday still have rows, and a row is never taken away when its night passes. The projection can't fix that, because nothing happens when a day ends. The query does instead: it counts only nights on or after today, so any stay that starts in the past matches nothing. Today's date in the hotel's time zone comes from the clock the query is given, and the tests state it with a `clock["Today"]` given.

The screen is not where these rules are enforced. `Book Room` refuses a stay that starts in the past (`stay-in-past`) or ends more than 180 days out (`booking-window-exceeded`), so a direct call can't book what the screen wouldn't offer.

## Tests

```mermaid
sliceTests
	test["Offers a room when every requested night is available"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				roomType: string = "double"
				capacity: int = 2
				nightlyRate: decimal = 180.00
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			clock["Today"] {
				date: date = 2026-08-25
			}
		when
			ui["Booking Screen"] {
				roomType: string = "double"
				capacity: int = 2
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
		then
			readModel["Room Availability"] {
				roomNumber: int = 101
				night: date = 2026-09-10
				nightlyRate: decimal = 180.00
				isAvailable: boolean = true
			}
			readModel["Room Availability"] {
				roomNumber: int = 101
				night: date = 2026-09-11
				nightlyRate: decimal = 180.00
				isAvailable: boolean = true
			}

	test["Excludes a room when a booking occupies one of the requested nights"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				capacity: int = 2
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			domainEvent["Room Booked"] {
				roomNumber: int = 101
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
			clock["Today"] {
				date: date = 2026-08-25
			}
		when
			ui["Booking Screen"] {
				roomType: string = "Any"
				capacity: int = 2
				checkIn: date = 2026-09-11
				checkOut: date = 2026-09-13
			}
		then
			none["No rooms match the requested dates"]

	test["Offers a room from the day an existing booking checks out"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				capacity: int = 2
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			domainEvent["Room Booked"] {
				roomNumber: int = 101
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
			clock["Today"] {
				date: date = 2026-08-25
			}
		when
			ui["Booking Screen"] {
				roomType: string = "Any"
				capacity: int = 2
				checkIn: date = 2026-09-12
				checkOut: date = 2026-09-14
			}
		then
			readModel["Room Availability"] {
				roomNumber: int = 101
				night: date = 2026-09-12
				isAvailable: boolean = true
			}
			readModel["Room Availability"] {
				roomNumber: int = 101
				night: date = 2026-09-13
				isAvailable: boolean = true
			}

	test["Offers nothing when the whole stay runs past the seeded horizon"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				capacity: int = 2
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			clock["Today"] {
				date: date = 2026-08-25
			}
		when
			ui["Booking Screen"] {
				roomType: string = "Any"
				capacity: int = 2
				checkIn: date = 2027-03-01
				checkOut: date = 2027-03-04
			}
		then
			none["No rooms match the requested dates"]

	test["Offers nothing when only part of the stay runs past the horizon"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				capacity: int = 2
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			clock["Today"] {
				date: date = 2026-08-25
			}
		when
			ui["Booking Screen"] {
				roomType: string = "Any"
				capacity: int = 2
				checkIn: date = 2027-02-20
				checkOut: date = 2027-02-24
			}
		then
			none["No rooms match the requested dates"]

	test["Offers nothing for dates that have already passed"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				capacity: int = 2
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			clock["Today"] {
				date: date = 2026-08-25
			}
		when
			ui["Booking Screen"] {
				roomType: string = "Any"
				capacity: int = 2
				checkIn: date = 2026-08-20
				checkOut: date = 2026-08-22
			}
		then
			none["No rooms match the requested dates"]

	test["Excludes a room that cannot seat the party"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				roomType: string = "double"
				capacity: int = 2
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			clock["Today"] {
				date: date = 2026-08-25
			}
		when
			ui["Booking Screen"] {
				roomType: string = "Any"
				capacity: int = 4
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
		then
			none["No rooms match the requested criteria"]

	test["Excludes a room of a different type"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				roomType: string = "double"
				capacity: int = 2
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			clock["Today"] {
				date: date = 2026-08-25
			}
		when
			ui["Booking Screen"] {
				roomType: string = "suite"
				capacity: int = 2
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
		then
			none["No rooms match the requested criteria"]

	test["Refuses a search whose check-out is the same day as check-in"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				roomType: string = "double"
				capacity: int = 2
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			clock["Today"] {
				date: date = 2026-08-25
			}
		when
			ui["Booking Screen"] {
				roomType: string = "Any"
				capacity: int = 2
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-10
			}
		then
			error invalid-stay-dates["Check-out must be after check-in"]

	test["Refuses a search whose check-out is before check-in"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				roomType: string = "double"
				capacity: int = 2
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			clock["Today"] {
				date: date = 2026-08-25
			}
		when
			ui["Booking Screen"] {
				roomType: string = "Any"
				capacity: int = 2
				checkIn: date = 2026-09-12
				checkOut: date = 2026-09-10
			}
		then
			error invalid-stay-dates["Check-out must be after check-in"]

	test["Offers rooms of every type when the search asks for Any"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				roomType: string = "Double"
				capacity: int = 2
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			domainEvent["Availability Rolled"] {
				roomNumber: int = 201
				roomType: string = "Suite"
				capacity: int = 4
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			clock["Today"] {
				date: date = 2026-08-25
			}
		when
			ui["Booking Screen"] {
				roomType: string = "Any"
				capacity: int = 2
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-11
			}
		then
			readModel["Room Availability"] {
				roomNumber: int = 101
				night: date = 2026-09-10
				roomType: string = "Double"
				isAvailable: boolean = true
			}
			readModel["Room Availability"] {
				roomNumber: int = 201
				night: date = 2026-09-10
				roomType: string = "Suite"
				isAvailable: boolean = true
			}

	test["Offers only rooms of the named type when the search names one"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				roomType: string = "Double"
				capacity: int = 2
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			domainEvent["Availability Rolled"] {
				roomNumber: int = 201
				roomType: string = "Suite"
				capacity: int = 4
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			clock["Today"] {
				date: date = 2026-08-25
			}
		when
			ui["Booking Screen"] {
				roomType: string = "Suite"
				capacity: int = 2
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-11
			}
		then
			readModel["Room Availability"] {
				roomNumber: int = 201
				night: date = 2026-09-10
				roomType: string = "Suite"
				isAvailable: boolean = true
			}

	test["Refuses a search with no room type"]
		given
			clock["Today"] {
				date: date = 2026-08-25
			}
		when
			ui["Booking Screen"] {
				capacity: int = 2
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
			}
		then
			error room-type-required["Choose a room type, or Any"]

	test["Offers a room for a stay whose last night is the rolled throughNight"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				capacity: int = 2
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			clock["Today"] {
				date: date = 2026-08-25
			}
		when
			ui["Booking Screen"] {
				roomType: string = "Any"
				capacity: int = 2
				checkIn: date = 2027-02-20
				checkOut: date = 2027-02-22
			}
		then
			readModel["Room Availability"] {
				roomNumber: int = 101
				night: date = 2027-02-20
				isAvailable: boolean = true
			}
			readModel["Room Availability"] {
				roomNumber: int = 101
				night: date = 2027-02-21
				isAvailable: boolean = true
			}

	test["Offers nothing for nights a later roll moved the calendar past"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				capacity: int = 2
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				capacity: int = 2
				fromNight: date = 2026-09-01
				throughNight: date = 2027-02-28
			}
			clock["Today"] {
				date: date = 2026-08-25
			}
		when
			ui["Booking Screen"] {
				roomType: string = "Any"
				capacity: int = 2
				checkIn: date = 2026-08-26
				checkOut: date = 2026-08-28
			}
		then
			none["No rooms match the requested dates"]

	test["Offers the nights an early checkout gave back"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				capacity: int = 2
				fromNight: date = 2026-08-25
				throughNight: date = 2027-02-21
			}
			domainEvent["Room Booked"] {
				roomNumber: int = 101
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-14
			}
			domainEvent["Checked Out"] {
				roomNumber: int = 101
				checkOut: date = 2026-09-14
				checkedOutAt: timestamp = 2026-09-11T08:00:00Z
			}
			clock["Today"] {
				date: date = 2026-09-11
			}
		when
			ui["Booking Screen"] {
				roomType: string = "Any"
				capacity: int = 2
				checkIn: date = 2026-09-11
				checkOut: date = 2026-09-14
			}
		then
			readModel["Room Availability"] {
				roomNumber: int = 101
				night: date = 2026-09-11
				isAvailable: boolean = true
			}
			readModel["Room Availability"] {
				roomNumber: int = 101
				night: date = 2026-09-12
				isAvailable: boolean = true
			}
			readModel["Room Availability"] {
				roomNumber: int = 101
				night: date = 2026-09-13
				isAvailable: boolean = true
			}

	test["Offers nothing for nights earlier this week that have passed"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				capacity: int = 2
				fromNight: date = 2026-09-07
				throughNight: date = 2027-03-06
			}
			clock["Today"] {
				date: date = 2026-09-09
			}
		when
			ui["Booking Screen"] {
				roomType: string = "Any"
				capacity: int = 2
				checkIn: date = 2026-09-08
				checkOut: date = 2026-09-10
			}
		then
			none["No rooms match the requested dates"]

	test["Offers a stay starting today"]
		given
			domainEvent["Availability Rolled"] {
				roomNumber: int = 101
				capacity: int = 2
				fromNight: date = 2026-09-07
				throughNight: date = 2027-03-06
			}
			clock["Today"] {
				date: date = 2026-09-09
			}
		when
			ui["Booking Screen"] {
				roomType: string = "Any"
				capacity: int = 2
				checkIn: date = 2026-09-09
				checkOut: date = 2026-09-10
			}
		then
			readModel["Room Availability"] {
				roomNumber: int = 101
				night: date = 2026-09-09
				isAvailable: boolean = true
			}
```
