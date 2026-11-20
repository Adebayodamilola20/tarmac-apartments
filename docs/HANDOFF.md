# Handoff: Tarmac Luxury Apartments

Last updated: 20 Nov 2026 (moved from the Mac mini to the MacBook).

## Who's who
- **Andril** is the user's software company. The user is Damilola / Stephen Adebayo, founder and engineer.
- **Tarmac** is the client. Tarmac Security is a security company with HQ in Jos (site: tarmacsecurity.ng, staff portal: portal.tarmacsecurity.ng). Tarmac also runs **Tarmac Luxury Apartments** (short-let serviced apartments). This project is for the apartments.
- The **MD / Director** is the person we're selling to. He monitors remotely and doesn't want to be on site.

## History (why the scope changed)
1. **Oct 2026: Tarmac Security operations portal.** A separate earlier project (`tarmac-portal`, demo at andril-tarmac-demo.vercel.app). Not this repo.
2. **Late Oct to early Nov 2026: "Tarmac Lounge" mini portal.** We built a small staff app for what we understood to be a lounge: 1 security, 1 receptionist, about 2 cleaners. It had clock-in by QR, checklists, money in and out, and salaries. Built as Next.js 16 + Convex and live at https://tarmac-lounge.vercel.app (Convex team `tarmac-security`, project `tarmac-lounge`). The code lives only on the Mac mini at `~/Projects/tarmac-lounge/app` and has no GitHub remote.
3. **19 Nov 2026: the MD wasn't impressed.** The user explained we hadn't had the full picture. Tarmac then sent a ChatGPT conversation describing what they actually want: a **Guest & Property Management System for Tarmac Luxury Apartments** (see `REQUIREMENTS.md`). The lounge app is now superseded. Don't build on it; reuse ideas (auth, Lagos time) only.
4. **19–20 Nov 2026: clickable prototype built** (`prototype/`). It has all 5 roles, works end to end with sample data, and is responsive. The user asked to **start building the real system** next.

## What exists now
- `prototype/index.html` is a single-file working demo with no server. Open it in a browser. Details are in `PROTOTYPE.md`.
- `prototype/src.html` is the source; `prototype/build.sh` inlines the crest into `index.html`.
- `tools/e2e.js` is a headless browser test that runs the full journey and checks for overflow at 10 widths.
- Brochure and website work for **Micade** (a different client) is not in this repo.

## Decisions made
- **Roles:** Director, Operations Manager, 2 Housekeepers, Security (day and night), plus a public Guest booking website.
- **Director and Ops Manager screens:** the user said to keep them as they are in the prototype.
- **Security:** kept simple, with three buttons: *Someone came in* (optional car plate), *Report a problem*, and *End my shift* (handover note). Plus Arrived / Left for expected guests.
- **Money:** the app never holds funds. Payments are Paystack to Tarmac's bank, or transfer, POS or cash recorded manually. The caution deposit is tracked, not held by us.
- **Testing:** all WhatsApp/SMS goes to 0903 295 0785 (the user's number). Use Paystack test mode with the user's own test keys.
- **Recommended defaults until Tarmac confirms:**
  - check-in at 2pm, check-out at 12 noon
  - full payment before check-in
  - caution deposit of ₦50,000
  - cancellation: more than 72 hours before arrival is a 100% refund, within 72 hours is 50%, same day is 0%
  - weekend rates for Friday and Saturday nights
  - expenses over ₦100,000 need the Director's approval
- **"Overdue":** a guest still checked in after 12:00 on their check-out day shows a red "Overdue".

## Next step
Start the **real build**, following `BUILD_PLAN.md`. Stage 1 is the foundation, with auth, apartments, bookings and the conflict check. Show the user working screens early and often. Deploy a preview on Vercel so he can show the MD on a phone.

## Waiting on Tarmac
The real apartment list and prices, staff names, policies, and photos. See `OPEN_QUESTIONS.md`. Build with defaults now and swap in real data later.
