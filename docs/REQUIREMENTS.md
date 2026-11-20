# Requirements: Tarmac Luxury Apartments

Source: a ChatGPT conversation Tarmac sent us on 19 Nov 2026 (shared as screenshots), plus a follow-up "Business Requirements" answer on 20 Nov 2026. Almost every specific detail was **"not yet provided"**, so the items below are mostly *recommendations* until management confirms them.

## The goal (in Tarmac's words, paraphrased)
An integrated business management platform, not a booking spreadsheet. The Operations Manager controls a central portal, housekeepers and security use it for their own duties, and the Director monitors everything from phone or computer. Tarmac should be managed by systems, not by the Director being there all the time.

The Director should be able to open the dashboard anywhere and immediately see:
- how many apartments are occupied
- revenue in
- which guests are arriving
- which apartments are ready
- what staff are doing

## System architecture (from their plan)
- **Director's Dashboard:** revenue, occupancy, bookings, staff performance.
- **Central Management Portal:** the Operations Manager controls all activities.
- **Modules:**
  - Reservations
  - Payments
  - Check-in
  - Check-out
  - Housekeeping
  - Security
  - Guest management
  - Reports

## What the production system should do
| Module | Production functionality |
|---|---|
| Online booking | Guests view availability and book directly |
| Reservations | Automatic confirmation and booking references |
| Payments | Online payments and verification |
| Guest management | Digital guest registration |
| Check-in | Arrival notifications and digital registration |
| Check-out | Departure, inspection and account reconciliation |
| Housekeeping | Automatic cleaning assignments |
| Security | Guest arrival, departure and incident logs |
| Management | Real-time operational dashboard |
| Finance | Revenue, expenses and outstanding balances |
| Marketing | Guest follow-ups and repeat booking campaigns |

## Integrations they recommend
- Payment: **Paystack or Flutterwave**.
- Guest communication: **WhatsApp Business**.
- Database: a secure cloud database.
- Booking calendar: centralised availability, synced with Airbnb and Booking.com **if** they use those.
- Notifications: automated SMS, email and WhatsApp.
- Online booking: a dedicated Tarmac Luxury Apartments website.
- Also: individual logins, access restrictions, audit trails, backups, and protection of guest data (NDPA).

## Their 5 stages
1. **Portal and workflows:** screens, booking rules, staff permissions, workflows. *(Our prototype covers this.)*
2. **Live database:** reservations, guests, apartments, payments and housekeeping in one database.
3. **Online booking and payments:** website, booking calendar, payment gateway, notifications.
4. **Staff deployment:** the Operations Manager, 2 housekeepers and security each get their own access.
5. **Director's dashboard:** remote monitoring of bookings, revenue, occupancy, guest experience and staff.

## Business requirements answers (20 Nov 2026)
1. **Apartments:** not provided (count, names, types, rates).
2. **Pricing:** not provided. Recommendation: weekday, weekend, holiday, weekly and monthly pricing.
3. **Staff:** 1 Operations Manager, 2 housekeepers, day and night security to confirm. No names yet.
   - The Operations Manager supervises reservations, housekeeping and staff reporting.
   - Housekeepers do cleaning and laundry.
   - Security covers arrivals, departures and safety.
4. **Check-in/out times:** not provided. Recommended check-in 2:00pm, check-out 12:00 noon.
5. **Payment before check-in:** not provided. Recommended: full payment, or a deposit with the balance before arrival.
6. **Caution deposit:** not provided. Recommended: collect before check-in, record it against the booking, inspect after checkout, refund promptly, and record any deductions with evidence.
7. **Cancellation:** not provided. The policy should cover:
   - cancelling more than 72 hours before arrival
   - cancelling within 72 hours
   - same-day cancellation
   - no-shows
   - early departure
   - exceptional refunds approved by management
8. **Guest ID:** NIN, international passport, or driver's licence. Collect only what's needed, and **don't keep copies of IDs without a lawful purpose and privacy safeguards**.
9. **Housekeeping checklists:**
   - **After checkout:** sheets and pillowcases, disinfect bathrooms, floors and surfaces, dust, kitchen and appliances, rubbish, toiletries and consumables, inspect towels and linen, check for damage or missing items, report maintenance, confirm ready.
   - **Daily, for occupied apartments:** beds on request, bathrooms, bins, toiletries, surfaces, towels per policy.
   - **Laundry:** tracked separately (linen and towels; washing, drying, replacement).
10. **Security records:**
    - arrivals (name, apartment, time) and departures
    - visitors (name, host, purpose, in and out)
    - vehicles (plate, type)
    - incidents (what, time, where, action taken)
    - shift handover
    - each guard uses their own account on their phone
11. **Booking channels:** WhatsApp, phone, walk-in, Airbnb, Booking.com, website. Which ones they actually use is not confirmed. If Airbnb or Booking.com is used, plan a calendar sync.
12. **Guest payment methods:** transfer, POS, cash, online (Paystack/Flutterwave). Record every transaction and **generate receipts**.
13. **Expense categories:**
    - utilities
    - diesel
    - housekeeping
    - laundry
    - maintenance
    - staff
    - security
    - guest supplies
    - administration

    The Ops Manager enters expenses and the Director approves them according to spending limits.
14. **Director's reports:**
    - **Daily:**
      - occupied and available apartments
      - arrivals and departures
      - new reservations
      - revenue collected
      - outstanding payments
      - refunds and caution deposits
      - daily expenses
      - housekeeping completion
      - security incidents
      - maintenance issues
    - **Weekly:**
      - total revenue
      - occupancy %
      - average nightly rate
      - revenue per available apartment
      - booking sources
      - cancellation rate
      - operating expenses
      - net operating performance
      - staff performance
      - outstanding maintenance
15. **Problems to prevent:**
    - double bookings
    - poor payment tracking
    - not knowing what's vacant
    - incomplete arrival and departure records
    - forgotten housekeeping
    - no view of staff activity
    - unrecorded expenses
    - slow reporting
    - missing guest info
    - no real-time visibility for the Director

## Not yet covered by the prototype (do in the real build)
- Laundry tracking.
- Holiday, weekly and monthly pricing (the prototype only has weekday and weekend rates).
- No-show and early-departure handling in the cancellation flow.
- Printable or WhatsApp receipts as actual documents.
- Airbnb / Booking.com iCal sync.
- Marketing follow-ups to past guests.
- Audit trail screen and backups.
