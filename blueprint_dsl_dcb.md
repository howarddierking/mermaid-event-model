# blueprint_dsl_dcb

The same hotel-booking model rewritten in Dynamic Consistency Boundary style: no aggregates, with `reads [...]` clauses on commands declaring the past event types they replay for consistency. Domain events without a `:<Aggregate>` qualifier land in a synthesized `Events` lane below `Time`.

## Model

```mermaid
eventModel
	actor Manager
	actor Guest
	actor System

	ui:Guest reg_ui["Registration UI"] {
		name: string
		email: string
		password: string
	}
	command Register {
		name: string
		email: string
		password: string
	}
		reads [Registered] by email
	domainEvent Registered {
		*email: string
		name: string
		registeredAt: timestamp
	}
	slice register["Register"]
		reg_ui-->Register
		Register-->Registered

	ui:Manager room_ui["Room Management"] {
		roomNumber: int
		floor: int
		roomType: string
		capacity: int
		nightlyRate: decimal
	}
	command addRoom["Add Room"] {
		roomNumber: int
		floor: int
		roomType: string
		capacity: int
		nightlyRate: decimal
	}
		reads [roomAdded] by roomNumber
	domainEvent roomAdded["Room Added"] {
		*roomNumber: int
		floor: int
		roomType: string
		capacity: int
		nightlyRate: decimal
	}
	readModel roomInventory["Room Inventory"] {
		*roomNumber: int
		floor: int
		roomType: string
		capacity: int
		nightlyRate: decimal
	}
	readModel avail["Room Availability"] {
		*roomNumber: int
		*night: date
		roomType: string
		capacity: int
		nightlyRate: decimal
		isAvailable: boolean
	}
	slice add_room["Add Room"]
		room_ui-->addRoom
		addRoom-->roomAdded

	slice view_room_inventory["View Room Inventory"]
		roomAdded-->roomInventory
		roomInventory-->room_ui

	externalEvent weekElapsed["Week Elapsed"] {
		occurredAt: date
	}
	command extendBookingWindow["Extend Booking Window"] {
		weekOf: date
	}
		reads [bookingWindowExtended] by weekOf
	domainEvent bookingWindowExtended["Booking Window Extended"] {
		*weekOf: date
		requiredThrough: date
	}
	readModel bookingWindow["Booking Window"] {
		weekOf: date
		requiredThrough: date
	}
	slice extend_booking_window["Extend Booking Window"]
		weekElapsed-->extendBookingWindow
		extendBookingWindow-->bookingWindowExtended

	slice track_booking_window["Track Booking Window"]
		bookingWindowExtended-->bookingWindow

	readModel horizon["Availability Horizon"] {
		*roomNumber: int
		roomType: string
		capacity: int
		nightlyRate: decimal
		seededThrough: date
	}
	automation:System availabilityMaintainer["Availability Maintainer"]
	command rollAvailability["Roll Availability"] {
		roomNumber: int
		roomType: string
		capacity: int
		nightlyRate: decimal
		fromNight: date
		throughNight: date
	}
		reads [roomAdded, availabilityRolled] by roomNumber
	domainEvent availabilityRolled["Availability Rolled"] {
		*roomNumber: int
		roomType: string
		capacity: int
		nightlyRate: decimal
		fromNight: date
		throughNight: date
		rolledAt: timestamp
	}
	slice track_availability_horizon["Track Availability Horizon"]
		roomAdded-->horizon
		availabilityRolled-->horizon

	slice roll_availability["Roll Availability"]
		horizon-->availabilityMaintainer
		bookingWindow-->availabilityMaintainer
		availabilityMaintainer-->rollAvailability
		rollAvailability-->availabilityRolled

	slice view_room_availability["View Room Availability"]
		availabilityRolled-->avail
		booked-->avail
		checkedOut-->avail
		avail-->booking_ui

	ui:Guest booking_ui["Booking Screen"] {
		email: string
		roomNumber: int
		roomType: string
		capacity: int
		nightlyRate: decimal
		checkIn: date
		checkOut: date
	}
	command bookRoom["Book Room"] {
		email: string
		roomNumber: int
		checkIn: date
		checkOut: date
		cardToken: string
	}
		reads [roomAdded, booked, checkedOut] by roomNumber
		reads [Registered] by email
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
	slice book_room["Book Room"]
		booking_ui-->bookRoom
		bookRoom-->booked

	readModel cleaning_schedule["Cleaning Schedule"] {
		*bookingId: UUID
		roomNumber: int
		guestCheckOut: date
		cleaningStatus: string
	}
	ui:Manager maintenance_ui["Maintenance UI"] {
		roomNumber: int
		guestCheckOut: date
		cleaningStatus: string
		cleanedBy: string
	}
	command readyRoom["Ready Room"] {
		roomNumber: int
		cleanedBy: string
	}
		reads [roomAdded, checkedOut, ready] by roomNumber
	domainEvent ready["Room Readied"] {
		*roomNumber: int
		cleanedBy: string
		readiedAt: timestamp
	}
	slice view_cleaning_schedule["View Cleaning Schedule"]
		booked-->cleaning_schedule
		checkedOut-->cleaning_schedule
		ready-->cleaning_schedule
		cleaning_schedule-->maintenance_ui

	slice ready_room["Ready Room"]
		maintenance_ui-->readyRoom
		readyRoom-->ready

	readModel bookingLookup["Booking Lookup"] {
		*bookingId: UUID
		roomNumber: int
	}
	ui:Guest checkin_ui["Check-in Screen"] {
		bookingId: UUID
		email: string
		roomNumber: int
	}
	command checkin["Check-in"] {
		bookingId: UUID
		email: string
		roomNumber: int
	}
		reads [booked, checkedIn] by bookingId
		reads [Registered] by email
		reads [checkedOut, ready] by roomNumber
	domainEvent checkedIn["Checked In"] {
		*bookingId: UUID
		*email: string
		guestName: string
		roomNumber: int
		checkOut: date
		checkedInAt: timestamp
	}
	readModel guestRoster["Guest Roster"] {
		*bookingId: UUID
		email: string
		guestName: string
		roomNumber: int
		checkedInAt: timestamp
		checkOutBy: timestamp
		isPresent: boolean
	}
	slice view_booking_lookup["View Booking Lookup"]
		booked-->bookingLookup
		bookingLookup-->checkin_ui

	slice check_in["Check-in"]
		checkin_ui-->checkin
		checkin-->checkedIn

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
		reads [checkedIn, checkedOut, guestLeft, guestArrived] by email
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

	automation:System checkOutAutomation["Check-out Automation"]
	command checkOutDeparted["Check Out Departed Guest"] {
		bookingId: UUID
		email: string
	}
		reads [checkedIn, checkedOut] by bookingId
		reads [checkedIn, guestLeft, guestArrived] by email
	domainEvent checkedOut["Checked Out"] {
		*bookingId: UUID
		*roomNumber: int
		*email: string
		checkOut: date
		checkedOutAt: timestamp
	}
	slice track_guest_presence["Track Guest Presence"]
		checkedIn-->guestRoster
		guestLeft-->guestRoster
		guestArrived-->guestRoster
		checkedOut-->guestRoster

	slice check_out_automation["Check-out Automation"]
		guestRoster-->checkOutAutomation
		checkOutAutomation-->checkOutDeparted
		checkOutDeparted-->checkedOut

	ui:Guest checkout_ui["Check-out Screen"] {
		bookingId: UUID
		email: string
	}
	command checkOut["Check Out"] {
		bookingId: UUID
		email: string
	}
		reads [booked, checkedIn, checkedOut] by bookingId
	slice check_out["Check Out"]
		checkout_ui-->checkOut
		checkOut-->checkedOut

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
	slice track_folio["Track Folio"]
		booked-->folio
		checkedIn-->folio
		checkedOut-->folio
		folioSettled-->folio
		settlementFailed-->folio
		folioSent-->folio

	automation:System folioSettler["Folio Settler"]
	command settleFolio["Settle Folio"] {
		bookingId: UUID
	}
		reads [booked, checkedOut, folioSettled, settlementFailed] by bookingId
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

	automation:System folioMailer["Folio Mailer"]
	command recordFolioSent["Record Folio Sent"] {
		bookingId: UUID
		email: string
		messageId: string
	}
		reads [folioSettled, folioSent] by bookingId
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
