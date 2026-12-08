# Track Folio

<!-- slice id: track_folio -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** View

```mermaid
eventModel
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
	domainEvent checkedIn["Checked In"] {
		*bookingId: UUID
		*email: string
		guestName: string
		roomNumber: int
		checkOut: date
		checkedInAt: timestamp
	}
	domainEvent checkedOut["Checked Out"] {
		*bookingId: UUID
		*roomNumber: int
		*email: string
		checkOut: date
		checkedOutAt: timestamp
	}
	readModel folio["Folio"] {
		*bookingId: UUID
		email: string
		guestName: string
		roomNumber: int
		checkIn: date
		checkOut: date
		nightlyRate: decimal
		nightsCharged: int
		totalCharges: decimal
		holdAmount: decimal
		capturedAmount: decimal
		chargedAmount: decimal
		status: string
	}
	domainEvent folioSettled["Folio Settled"] {
		*bookingId: UUID
		nightsCharged: int
		totalCharges: decimal
		capturedAmount: decimal
		chargedAmount: decimal
		releasedAmount: decimal
		settledAt: timestamp
	}
	domainEvent settlementFailed["Folio Settlement Failed"] {
		*bookingId: UUID
		capturedAmount: decimal
		reason: string
		failedAt: timestamp
	}
	domainEvent folioSent["Folio Sent"] {
		*bookingId: UUID
		email: string
		messageId: string
		sentAt: timestamp
	}
	slice track_folio["Track Folio"]
		booked-->folio
		checkedIn-->folio
		checkedOut-->folio
		folioSettled-->folio
		settlementFailed-->folio
		folioSent-->folio
```

## Description

The `Folio` is a booking's account: one row per booking, keyed by `bookingId`, showing what the guest is being charged and where settlement stands. It is the todo list for two automations: `settle_folio`, which settles it after checkout, and `send_folio`, which emails it to the guest once settled.

`Room Booked` opens the folio at the price of the booking: `nightsCharged` is the nights booked, `totalCharges` is the booking's `totalCost`, and `holdAmount` is the authorization hold, with `status` *Booked*. `Checked In` adds the `guestName` and sets *Checked in*. `Checked Out` sets *Checked out*, which makes the folio due for settlement. `Folio Settled` replaces the charges with the settled ones (an early checkout charges fewer nights), records `capturedAmount` and `chargedAmount`, and sets *Settled*. `Folio Settlement Failed` sets *Settlement failed* for staff to follow up. `Folio Sent` sets *Sent*.

Only room charges exist for now. Later charges, such as the minibar or room service, would arrive as new events that add to `totalCharges` here, and that `Settle Folio` reads too.

## Tests

```mermaid
sliceTests
	test["Opens a folio at the price of the booking"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
				cardToken: string = "tok-visa-4242"
				nightlyRate: decimal = 180.00
				totalCost: decimal = 360.00
				holdAmount: decimal = 270.00
				authorizationId: string = "auth-001"
			}
		then
			readModel["Folio"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				roomNumber: int = 101
				nightlyRate: decimal = 180.00
				nightsCharged: int = 2
				totalCharges: decimal = 360.00
				holdAmount: decimal = 270.00
				status: string = "Booked"
			}

	test["Records the guest's name at check-in"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
				cardToken: string = "tok-visa-4242"
				nightlyRate: decimal = 180.00
				totalCost: decimal = 360.00
				holdAmount: decimal = 270.00
				authorizationId: string = "auth-001"
			}
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				guestName: string = "Ada Lovelace"
			}
		then
			readModel["Folio"] {
				bookingId: UUID = "bk-001"
				guestName: string = "Ada Lovelace"
				status: string = "Checked in"
			}

	test["Is due for settlement once the guest checks out"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
				cardToken: string = "tok-visa-4242"
				nightlyRate: decimal = 180.00
				totalCost: decimal = 360.00
				holdAmount: decimal = 270.00
				authorizationId: string = "auth-001"
			}
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				guestName: string = "Ada Lovelace"
			}
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				checkedOutAt: timestamp = 2026-09-12T09:15:00Z
			}
		then
			readModel["Folio"] {
				bookingId: UUID = "bk-001"
				status: string = "Checked out"
			}

	test["Shows the settled charges"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-14
				cardToken: string = "tok-visa-4242"
				nightlyRate: decimal = 180.00
				totalCost: decimal = 720.00
				holdAmount: decimal = 540.00
				authorizationId: string = "auth-001"
			}
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				guestName: string = "Ada Lovelace"
			}
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				checkedOutAt: timestamp = 2026-09-11T08:00:00Z
			}
			domainEvent["Folio Settled"] {
				bookingId: UUID = "bk-001"
				nightsCharged: int = 1
				totalCharges: decimal = 180.00
				capturedAmount: decimal = 180.00
				chargedAmount: decimal = 0.00
				releasedAmount: decimal = 360.00
			}
		then
			readModel["Folio"] {
				bookingId: UUID = "bk-001"
				nightsCharged: int = 1
				totalCharges: decimal = 180.00
				capturedAmount: decimal = 180.00
				chargedAmount: decimal = 0.00
				status: string = "Settled"
			}

	test["Flags a failed settlement"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
				cardToken: string = "tok-visa-4242"
				nightlyRate: decimal = 180.00
				totalCost: decimal = 360.00
				holdAmount: decimal = 270.00
				authorizationId: string = "auth-001"
			}
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				guestName: string = "Ada Lovelace"
			}
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				checkedOutAt: timestamp = 2026-09-12T09:15:00Z
			}
			domainEvent["Folio Settlement Failed"] {
				bookingId: UUID = "bk-001"
				capturedAmount: decimal = 270.00
				reason: string = "Card declined"
			}
		then
			readModel["Folio"] {
				bookingId: UUID = "bk-001"
				status: string = "Settlement failed"
			}

	test["Shows that the folio was sent"]
		given
			domainEvent["Room Booked"] {
				bookingId: UUID = "bk-001"
				roomNumber: int = 101
				email: string = "ada@example.com"
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
				cardToken: string = "tok-visa-4242"
				nightlyRate: decimal = 180.00
				totalCost: decimal = 360.00
				holdAmount: decimal = 270.00
				authorizationId: string = "auth-001"
			}
			domainEvent["Checked In"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				guestName: string = "Ada Lovelace"
			}
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				checkedOutAt: timestamp = 2026-09-12T09:15:00Z
			}
			domainEvent["Folio Settled"] {
				bookingId: UUID = "bk-001"
				nightsCharged: int = 2
				totalCharges: decimal = 360.00
				capturedAmount: decimal = 270.00
				chargedAmount: decimal = 90.00
				releasedAmount: decimal = 0.00
			}
			domainEvent["Folio Sent"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}
		then
			readModel["Folio"] {
				bookingId: UUID = "bk-001"
				status: string = "Sent"
			}
```
