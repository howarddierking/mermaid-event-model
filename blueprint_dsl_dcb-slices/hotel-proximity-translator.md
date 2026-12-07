# Hotel Proximity Translator

<!-- slice id: hotel_proximity_translator -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** Translation `[abbreviated]`

```mermaid
eventModel
	externalEvent positionUpdated["Position Updated"] {
		email: string
		latitude: float
		longitude: float
		timestamp: timestamp
	}
	command hotelProximityTranslator["Hotel Proximity Translator"] {
		email: string
		latitude: float
		longitude: float
		observedAt: timestamp
	}
		reads [checkedIn["Checked In"], checkedOut["Checked Out"], guestLeft, guestArrived] by email
	domainEvent guestLeft["Guest Left Hotel"] {
		*email: string
		departedAt: timestamp
	}
	domainEvent guestArrived["Guest Arrived at Hotel"] {
		*email: string
		arrivedAt: timestamp
	}
	slice hotel_proximity_translator["Hotel Proximity Translator"]
		positionUpdated-->hotelProximityTranslator
		hotelProximityTranslator-->guestLeft
		hotelProximityTranslator-->guestArrived
```

## Description

A guest's phone reports `Position Updated` from outside the domain. The translator turns that feed into whether a checked-in guest is at the hotel or away. A guest may leave and come back many times during a stay, so it records each change, and only changes: `Guest Left Hotel` when a guest at the hotel is seen outside it, `Guest Arrived at Hotel` when a guest who left is seen inside it again.

The hotel's grounds are a rectangle, fixed in configuration: latitude 47.6200 to 47.6210 and longitude -122.3500 to -122.3480, edges included. A position inside the rectangle is at the hotel; any other position is away. The tests use 47.6205, -122.3490 for inside and 47.6300, -122.3400 for outside.

`Hotel Proximity Translator` reads `Checked In`, `Checked Out`, `Guest Left Hotel` and `Guest Arrived at Hotel` by `email`. The axis is named explicitly, so nothing is derived. A guest is checked in when their latest `Checked In` has no `Checked Out` after it. Checking in starts them at the hotel, since they checked in at the front desk. After that, their latest `Guest Left Hotel` or `Guest Arrived at Hotel` says where they are.

A position from a guest who isn't checked in, or one that doesn't change where a checked-in guest is, is ignored: nothing is emitted and nothing fails. A position feed repeats itself constantly, and most reports change nothing.

`departedAt` and `arrivedAt` are the position's `timestamp`, when the guest was seen, not when the report was processed.

## Tests

```mermaid
sliceTests
	test["Records a checked-in guest leaving the hotel"]
		given
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		when
			externalEvent["Position Updated"] {
				email: string = "ada@example.com"
				latitude: float = 47.6300
				longitude: float = -122.3400
				timestamp: timestamp = 2026-09-11T14:30:00Z
			}
		then
			domainEvent["Guest Left Hotel"] {
				email: string = "ada@example.com"
				departedAt: timestamp = 2026-09-11T14:30:00Z
			}

	test["Ignores a guest already away"]
		given
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
			domainEvent["Guest Left Hotel"] {
				email: string = "ada@example.com"
			}
		when
			externalEvent["Position Updated"] {
				email: string = "ada@example.com"
				latitude: float = 47.6300
				longitude: float = -122.3400
				timestamp: timestamp = 2026-09-11T18:05:00Z
			}
		then

	test["Records a guest coming back"]
		given
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
			domainEvent["Guest Left Hotel"] {
				email: string = "ada@example.com"
			}
		when
			externalEvent["Position Updated"] {
				email: string = "ada@example.com"
				latitude: float = 47.6205
				longitude: float = -122.3490
				timestamp: timestamp = 2026-09-11T18:05:00Z
			}
		then
			domainEvent["Guest Arrived at Hotel"] {
				email: string = "ada@example.com"
				arrivedAt: timestamp = 2026-09-11T18:05:00Z
			}

	test["Ignores a guest already at the hotel"]
		given
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		when
			externalEvent["Position Updated"] {
				email: string = "ada@example.com"
				latitude: float = 47.6205
				longitude: float = -122.3490
				timestamp: timestamp = 2026-09-11T14:30:00Z
			}
		then

	test["Ignores a guest who isn't checked in"]
		when
			externalEvent["Position Updated"] {
				email: string = "ada@example.com"
				latitude: float = 47.6300
				longitude: float = -122.3400
				timestamp: timestamp = 2026-09-11T14:30:00Z
			}
		then

	test["Ignores a guest who has checked out"]
		given
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		when
			externalEvent["Position Updated"] {
				email: string = "ada@example.com"
				latitude: float = 47.6300
				longitude: float = -122.3400
				timestamp: timestamp = 2026-09-11T14:30:00Z
			}
		then

	test["A new check-in starts the guest at the hotel"]
		given
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
			domainEvent["Guest Left Hotel"] {
				email: string = "ada@example.com"
			}
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-002"
				email: string = "ada@example.com"
			}
		when
			externalEvent["Position Updated"] {
				email: string = "ada@example.com"
				latitude: float = 47.6300
				longitude: float = -122.3400
				timestamp: timestamp = 2026-09-11T18:05:00Z
			}
		then
			domainEvent["Guest Left Hotel"] {
				email: string = "ada@example.com"
				departedAt: timestamp = 2026-09-11T18:05:00Z
			}
```
