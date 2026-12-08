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
	command recordFolioSent["Record Folio Sent"] {
		bookingId: UUID
		email: string
		messageId: string
	}
		reads [folioSettled["Folio Settled"], folioSent] by bookingId
	domainEvent folioSent["Folio Sent"] {
		*bookingId: UUID
		email: string
		messageId: string
		sentAt: timestamp
	}
	slice send_folio["Send Folio"]
		folio-->folioMailer
		folioMailer-->recordFolioSent
		recordFolioSent-->folioSent
```

## Description

Once a folio is settled, the guest is emailed their folio: what they were charged and how it was paid. The Folio Mailer watches the `Folio`. For each folio at *Settled*, it builds the email from the folio row, which holds everything the email shows: the guest's `email` and `guestName`, the room and stay, the nights charged, and the amounts captured and charged. It sends the email to the email gateway, a request/reply service. A folio whose settlement failed is not sent; staff resolve it first.

When the gateway accepts the message, the mailer issues `Record Folio Sent` with the folio's `bookingId` and `email` and the gateway's `messageId`. When the gateway doesn't accept it, the mailer issues nothing. The folio stays at *Settled* and is sent on a later pass; a repeated email attempt costs the guest nothing. Automation tests state the gateway's reply with a `response["Send Email"]` given. A test with no response is one where no email is sent.

Sending comes before recording, so a mailer that stops between the two will send the email again on its next pass. To keep the guest from receiving duplicates, the mailer passes the `bookingId` to the gateway as the message's idempotency key.

`Record Folio Sent` reads the booking's `Folio Settled` and `Folio Sent` by `bookingId`. The axis is named explicitly, so nothing is derived. It emits `Folio Sent` with the `email`, the `messageId` and `sentAt` (assigned by the system). A folio already recorded as sent is left alone: nothing is emitted and nothing fails. It refuses a folio that hasn't been settled (`folio-not-settled`).

## Services

```yaml
calls:
  - name: Send Email
    service: Email Gateway
    caller: folioMailer
    when: >-
      For each folio at Settled, before Record Folio Sent is issued. The body is
      built from the Folio row. bookingId is the idempotency key, so a mailer
      that stops between sending and recording doesn't email the guest twice.
      A reply with accepted false issues nothing; the folio is sent on a later
      pass.
    request:
      to: string
      subject: string
      body: string
      idempotencyKey: UUID
    reply:
      accepted: boolean
      messageId: string
```

## Tests

```mermaid
sliceTests
	test["Emails a settled folio and records it"]
		given
			readModel["Folio"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				guestName: string = "Ada Lovelace"
				roomNumber: int = 101
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
				nightsCharged: int = 2
				totalCharges: decimal = 360.00
				capturedAmount: decimal = 270.00
				chargedAmount: decimal = 90.00
				status: string = "Settled"
			}
			response["Send Email"] {
				accepted: boolean = true
				messageId: string = "msg-001"
			}
		when
			automation["Folio Mailer"]
		then
			command["Record Folio Sent"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				messageId: string = "msg-001"
			}

	test["Records nothing when the email gateway doesn't accept the message"]
		given
			readModel["Folio"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				guestName: string = "Ada Lovelace"
				roomNumber: int = 101
				checkIn: date = 2026-09-10
				checkOut: date = 2026-09-12
				nightsCharged: int = 2
				totalCharges: decimal = 360.00
				capturedAmount: decimal = 270.00
				chargedAmount: decimal = 90.00
				status: string = "Settled"
			}
			response["Send Email"] {
				accepted: boolean = false
			}
		when
			automation["Folio Mailer"]
		then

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

	test["Records that the folio was sent"]
		given
			domainEvent["Folio Settled"] {
				bookingId: UUID = "bk-001"
				totalCharges: decimal = 360.00
			}
		when
			command["Record Folio Sent"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				messageId: string = "msg-001"
			}
		then
			domainEvent["Folio Sent"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				messageId: string = "msg-001"
			}

	test["Does nothing for a folio already recorded as sent"]
		given
			domainEvent["Folio Settled"] {
				bookingId: UUID = "bk-001"
				totalCharges: decimal = 360.00
			}
			domainEvent["Folio Sent"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				messageId: string = "msg-001"
			}
		when
			command["Record Folio Sent"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				messageId: string = "msg-001"
			}
		then

	test["Refuses a folio that hasn't been settled"]
		when
			command["Record Folio Sent"] {
				bookingId: UUID = "bk-001"
				email: string = "ada@example.com"
				messageId: string = "msg-001"
			}
		then
			error folio-not-settled["This folio has not been settled"]
```
