# The clickable prototype (`prototype/`)

A single HTML file with sample data and no server. It saves to `localStorage`, so a refresh keeps changes, and **Reset demo** restores the starting data. The data is re-seeded every day relative to "today" (Africa/Lagos time), so it always looks current.

- Open: `prototype/index.html` in any browser.
- Edit `prototype/src.html`, then run `prototype/build.sh` (it inlines `crest.b64` into `index.html`).
- Deep links for screenshots: `index.html#role=manager&page=apts`. Roles are `director`, `manager`, `housekeeper`, `security` and `site`. Add `&hk=hk2` to view the second housekeeper.
- Test: `tools/e2e.js`. It needs puppeteer (`npm i puppeteer` in `tools/`). It sweeps all views at 10 widths for overflow and runs the main flows.

## Look
- Tarmac colours: black `#0F0F0F`, white, green `#17803F`, ground `#F3F3F1`. Font: Archivo.
- Layout: a sidebar on screens 1024px and wider; a top bar with a scrolling menu below that. Cards use auto-fill grids. Number strips use container queries (`.kpis.k4/.k5/.k6`).
- Pop-ups are centred on desktop and slide up as bottom sheets on phones.
- A grey demo bar at the top switches between the 5 roles. It is **not part of the product**.

## Roles and screens
### Director: Overview, Reports, Approvals
- **Hero:** apartments occupied tonight "5 of 8", % occupied, number ready, plus money in today, this month, owed by guests, and caution deposits held.
- **Waiting for your approval:** expenses over the limit, with Approve / Reject.
- **Cards:**
  - arriving today
  - leaving today ("Still in", red **"Overdue"** after 12:00)
  - apartments status (Occupied / Ready / Being cleaned / Maintenance)
  - staff right now
  - money owed
  - reported today
- **Reports:** Today / This week / This month. Shows:
  - money in, expenses, left over
  - occupancy %, average nightly rate, revenue per apartment-night
  - bookings by source and cancellation rate
  - by apartment
  - expenses by category
  - operations counts

### Ops Manager: Today, Reservations, Apartments, Guests, Housekeeping, Payments, Expenses, Reports, Staff & settings
- **Today:** a number strip, then Arrivals (**Check in**), Departures (**Check out**), Housekeeping, From the gate, and Problems reported.
- **New reservation:**
  - **Live conflict check.** If the same apartment overlaps those dates it's blocked, and the free alternatives are shown as chips.
  - Price breakdown with weekday and weekend nights.
  - Source is one of WhatsApp, Phone, Walk-in, Website, Airbnb or Booking.com.
  - Optional deposit.
- **Check in:**
  - It's blocked if the apartment is still being cleaned or is in maintenance.
  - ID type and number are required.
  - The balance is collected, and the "full payment first" rule is enforced.
  - The caution deposit is collected.
- **Check out:**
  - Tick keys returned, inspected, and nothing damaged.
  - Add damage or extras.
  - The amount owed is **taken from the caution deposit first**, and the rest is refunded.
  - Anything above the deposit must be collected.
  - A **cleaning job is created automatically** for the housekeeper with the fewest open jobs.
- **Cancel:** the refund is worked out from the draft 72-hour policy and can be edited. It's recorded as a negative payment.
- **Apartments:** a 14-day availability calendar (tap an empty day to book; weekends shaded) and a status table (Mark ready / Maintenance).
- **Guests:** search, stays, total paid, history, "Book again".
- **Housekeeping:** jobs per housekeeper, reassign, new job.
- **Payments:** owed (Record), latest payments, caution deposits held.
- **Expenses:** each has a category. Anything over the limit goes to the Director as "Waiting for Director".
- **Staff & settings:**
  - staff and access
  - rules: full payment first, caution amount, approval limit, times, draft cancellation policy
  - weekday and weekend rates per apartment
  - **Messages sent (test mode, all to 0903 295 0785)**

### Housekeeper: My jobs
- A job list and checklist side by side on wide screens, one at a time on a phone.
- Tick items. When everything is ticked, "Apartment is ready for guests" sets the apartment to Ready.
- "Report a problem" goes to the manager and the Director.

### Security: Gate, Full log
- Three buttons: **Someone came in** (name, apartment, why, optional car plate), **Report a problem** (what, where, action), **End my shift** (handover note shown to the next guard).
- Guests expected: **Arrived**. The manager then sees "At the gate".
- Leaving today: **Left**. If the guest hasn't checked out, the manager is warned.
- Visitors on site: **Left** records the exit time.
- Today's log.

### Guest website
1. Pick dates. Only free apartments show, with the total (weekend nights priced higher).
2. Enter details and "Pay and confirm" (simulated).
3. Get a booking reference. The booking appears instantly for the manager and the Director.

## The chain that sells it
1. Website booking: the manager and the Director see it.
2. Security taps Arrived: the manager sees "At the gate".
3. The manager checks the guest in (ID, payment, deposit): the Director's numbers move.
4. The manager checks the guest out (deposit settles the balance): a cleaning job is sent automatically.
5. The housekeeper ticks the checklist: the apartment shows Ready.

## Data shape (to mirror in the real database)
- `apts {id, name, type, rate, wknd, state: ready|cleaning|maintenance}`. "occupied" is derived from a checked-in booking.
- `guests {id, name, phone, idType, idNo}`
- `res {ref "TLA-1050", guest, apt, from, to, status: booked|in|out|cancelled, source, extra, created, caution, cautionState: held|refunded, cautionRefund}`
- `pays {ref, amount (negative = refund), method: Transfer|POS|Cash|Online|From caution|Refund, at}`
- `tasks {apt, kind: Checkout clean|Daily clean, who, items[{t, done}], status: todo|doing|done, doneAt}`
- `log {kind: Arrival|Departure|Visitor|Vehicle|Incident|Problem|Shift|Handover, text, who, at, ref?, visitor?, out?, action?}`
- `exps {cat, what, amount, day, status: approved|pending|rejected}`
- `staff {id, name, role, access}`
- `msgs {to, text, at}` (the outbox)
- `rules {fullPayFirst, caution, approvalLimit, checkIn, checkOut}`
- **Overlap rule:** `a.from < b.to && b.from < a.to`. A check-out day can be someone else's check-in day.
