# Tarmac Luxury Apartments: notes for Claude

Read these first, in this order:
1. `docs/HANDOFF.md`: who the client is, what happened so far, what's next.
2. `docs/REQUIREMENTS.md`: what Tarmac asked for, plus the recommendations they sent.
3. `docs/PROTOTYPE.md`: how the clickable prototype works (`prototype/`).
4. `docs/BUILD_PLAN.md`: how to build the real system.
5. `docs/OPEN_QUESTIONS.md`: what is still unknown, and the default to use until it's answered.

## Working with the user (Damilola / Stephen, founder of Andril)
- Keep replies short and direct, in plain words. He is often busy and on his phone.
- He hates AI-looking design: generic templates, boxy UIs, gradients, emoji. Keep Tarmac's own colours: black, the white crest, and their website's royal blue #2623E7 (tarmacsecurity.ng). Green #17803F is only for "good" states (Ready, Paid, In house).
- **Never add features he didn't ask for.** He has been angry about unrequested extras before (for example a "free pilot"). Suggest them in one line instead.
- Everything must be **responsive on every device** (phone, tablet, laptop, wide screen). He was angry when the Director view was phone-width on a laptop.
- Explain things in plain language. The client (Tarmac's MD and staff) is not technical.
- Before saying something is done, test it yourself: a headless browser, screenshots at several widths, and the full guest journey.

## Hard rules
- The platform **never holds money**. Paystack pays Tarmac's bank directly, and the app only records payments.
- Test messages (WhatsApp/SMS) go to the user's own number, **0903 295 0785**, until launch. Use test or sandbox keys only.
- Never commit secrets. Keep keys in env vars or Convex env, never in git.
- Apartment names, prices and staff names in the prototype are **samples**. Don't present them as real.
