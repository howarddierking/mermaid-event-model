# Settle Folio

<!-- slice id: settle_folio -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** Automation

```mermaid
eventModel
	actor System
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
	automation:System folioSettler["Folio Settler"]
	command settleFolio["Settle Folio"] {
		bookingId: UUID
	}
		reads [booked["Room Booked"], checkedOut["Checked Out"], folioSettled, settlementFailed] by bookingId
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
	slice settle_folio["Settle Folio"]
		folio-->folioSettler
		folioSettler-->settleFolio
		settleFolio-->folioSettled
		settleFolio-->settlementFailed
```

## Description

After a guest checks out, the hotel collects payment for the stay. The Folio Settler watches the `Folio` and, for each folio at *Checked out*, issues `Settle Folio` with its `bookingId`.

`Settle Folio` reads the booking's `Room Booked`, `Checked Out`, `Folio Settled` and `Folio Settlement Failed` by `bookingId`. The axis is named explicitly, so nothing is derived. It works out the charges from those events, not from the folio:

- `nightsCharged` is the nights the guest stayed: from `checkIn` to the day of `checkedOutAt` in the hotel's time zone (taken as UTC in the tests), at least 1 and at most the nights booked. A guest who leaves early pays only for the nights they used, since those they didn't are offered to other guests again.
- `totalCharges` = `nightsCharged` × the booking's `nightlyRate`.

It then settles with the payment gateway, a request/reply service, in two calls:

1. **Capture the hold.** An authorization hold only reserves money on the card; capturing it collects it. It captures the hold (`authorizationId`) for the smaller of `holdAmount` and `totalCharges`. Anything held beyond the charges is released (`releasedAmount`).
2. **Charge the remainder.** If `totalCharges` is more than the hold, it charges the difference to the card (`cardToken`). If not, there is nothing left to charge and it makes no second call.

Tests state each reply with a `response["Capture Hold"]` or `response["Charge Card"]` given. A test with no response for a call is one where that call isn't made.

When both succeed it emits `Folio Settled` with `nightsCharged`, `totalCharges`, `capturedAmount`, `chargedAmount`, `releasedAmount` and `settledAt` (the time of settlement, assigned by the system). When either is declined it emits `Folio Settlement Failed` with the `reason` and the `capturedAmount` collected before the failure (zero if the capture itself failed), and the folio shows it for staff to follow up. It is not retried automatically, which could repeat a charge against a card that keeps declining, and no folio is emailed.

It refuses a booking that hasn't been checked out (`not-checked-out`). A folio already settled, or whose settlement already failed, is left alone: nothing is emitted and nothing fails.

## Services

```yaml
calls:
  - name: Capture Hold
    service: Payment Gateway
    caller: settleFolio
    when: >-
      Always, for the smaller of holdAmount and totalCharges. Capturing less
      than the hold releases the rest. A reply with approved false records
      Folio Settlement Failed with capturedAmount 0.
    request:
      authorizationId: string
      amount: decimal
    reply:
      approved: boolean
      declineReason: string
  - name: Charge Card
    service: Payment Gateway
    caller: settleFolio
    when: >-
      Only after a successful capture, and only when totalCharges is more than
      holdAmount, for the difference. A reply with approved false records Folio
      Settlement Failed with the amount already captured.
    request:
      cardToken: string
      amount: decimal
    reply:
      approved: boolean
      declineReason: string
```

## Tests

```mermaid
sliceTests
	test["Settles a folio that has been checked out"]
		given
			readModel["Folio"] {
				bookingId: UUID = "bk-001"
				status: string = "Checked out"
			}
		when
			automation["Folio Settler"]
		then
			command["Settle Folio"] {
				bookingId: UUID = "bk-001"
			}

	test["Leaves a folio that is already settled"]
		given
			readModel["Folio"] {
				bookingId: UUID = "bk-001"
				status: string = "Settled"
			}
		when
			automation["Folio Settler"]
		then

	test["Leaves a folio whose settlement failed"]
		given
			readModel["Folio"] {
				bookingId: UUID = "bk-001"
				status: string = "Settlement failed"
			}
		when
			automation["Folio Settler"]
		then

	test["Captures the hold and charges the rest"]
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
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				checkedOutAt: timestamp = 2026-09-12T09:15:00Z
			}
			response["Capture Hold"] {
				approved: boolean = true
			}
			response["Charge Card"] {
				approved: boolean = true
			}
		when
			command["Settle Folio"] {
				bookingId: UUID = "bk-001"
			}
		then
			domainEvent["Folio Settled"] {
				bookingId: UUID = "bk-001"
				nightsCharged: int = 2
				totalCharges: decimal = 360.00
				capturedAmount: decimal = 270.00
				chargedAmount: decimal = 90.00
				releasedAmount: decimal = 0.00
			}

	test["Charges only the nights stayed after an early checkout"]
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
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				checkedOutAt: timestamp = 2026-09-11T08:00:00Z
			}
			response["Capture Hold"] {
				approved: boolean = true
			}
		when
			command["Settle Folio"] {
				bookingId: UUID = "bk-001"
			}
		then
			domainEvent["Folio Settled"] {
				bookingId: UUID = "bk-001"
				nightsCharged: int = 1
				totalCharges: decimal = 180.00
				capturedAmount: decimal = 180.00
				chargedAmount: decimal = 0.00
				releasedAmount: decimal = 360.00
			}

	test["Charges one night for a same-day checkout"]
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
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				checkedOutAt: timestamp = 2026-09-10T22:00:00Z
			}
			response["Capture Hold"] {
				approved: boolean = true
			}
		when
			command["Settle Folio"] {
				bookingId: UUID = "bk-001"
			}
		then
			domainEvent["Folio Settled"] {
				bookingId: UUID = "bk-001"
				nightsCharged: int = 1
				totalCharges: decimal = 180.00
				capturedAmount: decimal = 180.00
				chargedAmount: decimal = 0.00
				releasedAmount: decimal = 90.00
			}

	test["Charges no more than the nights booked"]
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
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				checkedOutAt: timestamp = 2026-09-13T11:00:00Z
			}
			response["Capture Hold"] {
				approved: boolean = true
			}
			response["Charge Card"] {
				approved: boolean = true
			}
		when
			command["Settle Folio"] {
				bookingId: UUID = "bk-001"
			}
		then
			domainEvent["Folio Settled"] {
				bookingId: UUID = "bk-001"
				nightsCharged: int = 2
				totalCharges: decimal = 360.00
				capturedAmount: decimal = 270.00
				chargedAmount: decimal = 90.00
				releasedAmount: decimal = 0.00
			}

	test["Records a failed capture"]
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
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				checkedOutAt: timestamp = 2026-09-12T09:15:00Z
			}
			response["Capture Hold"] {
				approved: boolean = false
				declineReason: string = "Authorization expired"
			}
		when
			command["Settle Folio"] {
				bookingId: UUID = "bk-001"
			}
		then
			domainEvent["Folio Settlement Failed"] {
				bookingId: UUID = "bk-001"
				capturedAmount: decimal = 0.00
				reason: string = "Authorization expired"
			}

	test["Records a declined charge after the hold was captured"]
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
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				checkedOutAt: timestamp = 2026-09-12T09:15:00Z
			}
			response["Capture Hold"] {
				approved: boolean = true
			}
			response["Charge Card"] {
				approved: boolean = false
				declineReason: string = "Card declined"
			}
		when
			command["Settle Folio"] {
				bookingId: UUID = "bk-001"
			}
		then
			domainEvent["Folio Settlement Failed"] {
				bookingId: UUID = "bk-001"
				capturedAmount: decimal = 270.00
				reason: string = "Card declined"
			}

	test["Does nothing for a folio already settled"]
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
		when
			command["Settle Folio"] {
				bookingId: UUID = "bk-001"
			}
		then

	test["Does nothing after a failed settlement"]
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
			domainEvent["Checked Out"] {
				bookingId: UUID = "bk-001"
				checkedOutAt: timestamp = 2026-09-12T09:15:00Z
			}
			domainEvent["Folio Settlement Failed"] {
				bookingId: UUID = "bk-001"
				capturedAmount: decimal = 0.00
				reason: string = "Authorization expired"
			}
		when
			command["Settle Folio"] {
				bookingId: UUID = "bk-001"
			}
		then

	test["Refuses a booking that hasn't been checked out"]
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
		when
			command["Settle Folio"] {
				bookingId: UUID = "bk-001"
			}
		then
			error not-checked-out["This booking has not been checked out"]
```
