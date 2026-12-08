# Send Folio

<!-- slice id: send_folio -->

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
	automation:System folioMailer["Folio Mailer"]
	command sendFolio["Send Folio"] {
		bookingId: UUID
	}
		reads [booked["Room Booked"], checkedIn["Checked In"], folioSettled["Folio Settled"], folioSent] by bookingId
	domainEvent folioSent["Folio Sent"] {
		*bookingId: UUID
		email: string
		sentAt: timestamp
	}
	slice send_folio["Send Folio"]
		folio-->folioMailer
		folioMailer-->sendFolio
		sendFolio-->folioSent
```

## Description

Once a folio is settled, the guest is emailed their folio: what they were charged and how it was paid. The Folio Mailer watches the `Folio` and, for each folio at *Settled*, issues `Send Folio` with its `bookingId`. A folio whose settlement failed is not sent; staff resolve it first.

`Send Folio` reads the booking's `Room Booked` (the guest's `email`, the stay and the rate), `Checked In` (`guestName`), `Folio Settled` (the charges) and `Folio Sent` by `bookingId`. The axis is named explicitly, so nothing is derived. It builds the folio from those events and sends it through the hotel's email service, a request/reply service; tests state its reply with a `response["Send Email"]` given.

When the email service accepts the message it emits `Folio Sent` with the `email` it went to and `sentAt` (assigned by the system). A folio already sent is left alone: nothing is emitted and nothing fails, so the guest never gets it twice. It refuses a folio that hasn't been settled (`folio-not-settled`), and refuses when the email service doesn't accept the message (`email-not-sent`), leaving the folio at *Settled* so the automation tries again. Unlike a payment, a repeated email attempt costs the guest nothing.

## Tests

```mermaid
sliceTests
	test["Sends a settled folio"]
		given
			readModel["Folio"] {
				bookingId: UUID = "bk-001"
				status: string = "Settled"
			}
		when
			automation["Folio Mailer"]
		then
			command["Send Folio"] {
				bookingId: UUID = "bk-001"
			}

	test["Leaves a folio that has been sent"]
		given
			readModel["Folio"] {
				bookingId: UUID = "bk-001"
				status: string = "Sent"
			}
		when
			automation["Folio Mailer"]
		then

	test["Leaves a folio whose settlement failed"]
		given
			readModel["Folio"] {
				bookingId: UUID = "bk-001"
				status: string = "Settlement failed"
			}
		when
			automation["Folio Mailer"]
		then

	test["Emails the folio to the guest"]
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
			domainEvent["Folio Settled"] {
				bookingId: UUID = "bk-001"
				nightsCharged: int = 2
				totalCharges: decimal = 360.00
				capturedAmount: decimal = 270.00
				chargedAmount: decimal = 90.00
				releasedAmount: decimal = 0.00
			}
			response["Send Email"] {
				accepted: boolean = true
			}
		when
			command["Send Folio"] {
				bookingId: UUID = "bk-001"
			}
		then
			domainEvent["Folio Sent"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
			}

	test["Does nothing for a folio already sent"]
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
		when
			command["Send Folio"] {
				bookingId: UUID = "bk-001"
			}
		then

	test["Refuses a folio that hasn't been settled"]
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
		when
			command["Send Folio"] {
				bookingId: UUID = "bk-001"
			}
		then
			error folio-not-settled["This folio has not been settled"]

	test["Refuses when the email service doesn't accept the message"]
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
			domainEvent["Folio Settled"] {
				bookingId: UUID = "bk-001"
				nightsCharged: int = 2
				totalCharges: decimal = 360.00
				capturedAmount: decimal = 270.00
				chargedAmount: decimal = 90.00
				releasedAmount: decimal = 0.00
			}
			response["Send Email"] {
				accepted: boolean = false
			}
		when
			command["Send Folio"] {
				bookingId: UUID = "bk-001"
			}
		then
			error email-not-sent["The folio email could not be sent"]
```
