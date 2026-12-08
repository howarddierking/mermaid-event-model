# View Sales Report

<!-- slice id: view_sales_report -->

## Model

<!-- Derived from the parent eventModel and refreshed on every spec-slices run. Do not hand-edit. -->

**Pattern:** View

```mermaid
eventModel
	actor Manager
	domainEvent folioSettled["Folio Settled"] {
		*bookingId: UUID
		nightsCharged: int
		totalCharges: decimal
		capturedAmount: decimal
		chargedAmount: decimal
		releasedAmount: decimal
		settledAt: timestamp
	}
	readModel salesReport["Sales Report"] {
		totalRevenue: decimal
		transactionCount: int
		averageBookingValue: decimal
	}
	ui:Manager sales_ui["Sales Report UI"] {
		totalRevenue: decimal
		transactionCount: int
		averageBookingValue: decimal
	}
	slice view_sales_report["View Sales Report"]
		folioSettled-->salesReport
		salesReport-->sales_ui
```

## Description

A Manager sees how much the hotel has taken in on the Sales Report screen. The `Sales Report` is a single row, not keyed by anything, built from every `Folio Settled`:

- `totalRevenue` is the sum of the settled folios' `totalCharges`, what guests actually paid for their stays,
- `transactionCount` is the number of settled folios,
- `averageBookingValue` is `totalRevenue` divided by `transactionCount`, rounded to the cent.

Only settled folios count. A booking whose settlement failed has taken no payment yet, and a booking still in progress hasn't been charged. Until the first folio is settled there is nothing to report.

## Tests

```mermaid
sliceTests
	test["Reports a settled folio"]
		given
			domainEvent["Folio Settled"] {
				bookingId: UUID = "bk-001"
				totalCharges: decimal = 360.00
			}
		then
			readModel["Sales Report"] {
				totalRevenue: decimal = 360.00
				transactionCount: int = 1
				averageBookingValue: decimal = 360.00
			}

	test["Totals and averages every settled folio"]
		given
			domainEvent["Folio Settled"] {
				bookingId: UUID = "bk-001"
				totalCharges: decimal = 360.00
			}
			domainEvent["Folio Settled"] {
				bookingId: UUID = "bk-002"
				totalCharges: decimal = 180.00
			}
			domainEvent["Folio Settled"] {
				bookingId: UUID = "bk-003"
				totalCharges: decimal = 100.00
			}
		then
			readModel["Sales Report"] {
				totalRevenue: decimal = 640.00
				transactionCount: int = 3
				averageBookingValue: decimal = 213.33
			}

	test["Counts a failed settlement as no revenue"]
		given
			domainEvent["Folio Settlement Failed"] {
				bookingId: UUID = "bk-001"
				reason: string = "Card declined"
			}
		then
			none["No bookings have been settled yet"]

	test["Reports nothing before any folio is settled"]
		then
			none["No bookings have been settled yet"]
```
