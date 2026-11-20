# Build plan: the real system

The user said "start building it" on 20 Nov 2026. Build the real app to match the prototype's screens and behaviour. The Director and Ops Manager screens should stay as they are in the prototype.

## Stack (recommended, same as our last Tarmac app, so it's proven)
- **Next.js (App Router) + TypeScript**, deployed on **Vercel**.
- **Convex** for the database, real-time updates (the Director's screen updates live) and server functions. Use a **new Convex project** under the existing team `tarmac-security`, e.g. `tarmac-apartments`. Ask the user before creating it.
- **Auth:** email + password per staff member, with roles enforced **server-side** in every Convex function. The Director and Ops Manager are created by us from the CLI, and other staff are created by the Ops Manager in Settings.
  - Hash passwords and lock out after 5 wrong tries.
  - Session tokens: we used localStorage tokens before; HttpOnly cookies are better when the domain allows.
- **Payments:** Paystack (test mode for now, with the user's test keys in env). Verify on the server via webhook plus a verify call, never trust the client. The money settles to Tarmac's bank; we only store references.
- **Messages:** start with an outbox table and a provider adapter. In test mode, every message goes to **0903 295 0785**. WhatsApp Cloud API or Termii later. Keep the adapter swappable.
- **Time:** everything in Africa/Lagos. Store dates as `YYYY-MM-DD` strings for stays and ISO timestamps for events.
- **Styling:** plain CSS or CSS modules carrying over the prototype's tokens and classes. Don't introduce a UI kit that changes the look.

## Stages (show the user working screens after each)
1. **Foundation**
   - Repo set-up, Convex schema (mirror `PROTOTYPE.md` "Data shape"), auth and roles, app shell (sidebar / top bar).
   - Apartments with weekday and weekend rates, reservations with the server-side conflict check, and the availability calendar.
   - Seed script with sample apartments.
2. **Front desk:** check-in (ID, payment, caution), check-out (inspection, caution settlement, auto cleaning job), cancellations with the refund policy, guests, payments and receipts.
3. **Staff apps:** housekeeper jobs and checklist, problems; security gate log (arrived, left, visitors with car plate, problems, handover); "Overdue" after check-out time.
4. **Director:** overview, reports (today, week, month), expense approvals; expenses with categories and an approval limit.
5. **Guest website + Paystack (test) + messages outbox:** public availability, booking and payment, then confirmation. Webhook-verified.
6. **Hardening:**
   - audit trail of who did what
   - backups / export
   - guest-data privacy (NDPA): no ID image storage by default
   - rate limits
   - responsive checks at 320–1920px
   - an e2e test of the whole guest journey
7. **Later, once Tarmac confirms:**
   - laundry tracking
   - holiday, weekly and monthly pricing
   - Airbnb / Booking.com iCal sync
   - marketing follow-ups
   - real domain
   - live Paystack keys
   - real WhatsApp number

## Definition of done for each stage
- Works on phone, tablet and laptop (no horizontal scroll, nothing cut off).
- Role rules are enforced on the server, not just hidden in the UI.
- An e2e run of the affected flow passes. Screenshots go to the user.
- A Vercel preview link the user can open on his phone.
