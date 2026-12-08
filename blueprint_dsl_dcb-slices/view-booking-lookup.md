# View Booking Lookup

<!-- slice id: view_booking_lookup -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** View

```mermaid
eventModel
	actor Guest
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
	readModel bookingLookup["Booking Lookup"] {
		*bookingId: UUID
		roomNumber: int
	}
	ui:Guest checkin_ui["Check-in Screen"] {
		bookingId: UUID
		email: string
		guestName: string
		roomNumber: int
	}
	slice view_booking_lookup["View Booking Lookup"]
		booked-->bookingLookup
		bookingLookup-->checkin_ui
```

## Description

`Booking Lookup` maps each booking to its room, one row per `bookingId`. The Check-in Screen uses it to find the room for the `bookingId` a guest enters, so `Check-in` can carry the `roomNumber` its cleaning rule needs. It is only a lookup: `Check-in` itself confirms the room number against the booking.

## Tests

```mermaid
sliceTests
	test["Maps a booking to its room"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
			}
		then
			readModel["Booking Lookup"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
			}

	test["Maps each booking separately"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
			}
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-002"
				roomNumber: int = 102
			}
		then
			readModel["Booking Lookup"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
			}
			readModel["Booking Lookup"] {
				bookingId: UUID = "bk-002"
				roomNumber: int = 102
			}
```
