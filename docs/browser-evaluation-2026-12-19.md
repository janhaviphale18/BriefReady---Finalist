# BriefReady cross-stage browser evaluation — 19 December 2026

## Test basis and boundary

The user's master QA issue register was reopened and used as the acceptance checklist. The exact original restaurant Paste, Reply and Drift messages were not available in the accessible files. The full restaurant run therefore used the explicitly documented reconstructed regression fixture in `qa-test-fixtures-2026-12-19.md`; it is not represented as a verbatim replay of the original user text. The fixture includes six assumed page names, the five exclusions, WordPress/admin constraints, menu fields, reservation fields, dates, materials, payment arrangements, placeholders, brand colours and open hosting/maintenance responsibilities.

- Browser: Chromium, headless.
- Desktop viewport: 1440 × 900.
- Mobile viewport: 390 × 844.
- The actual frontend source modules and stylesheet were loaded into a real Chromium page context and exercised with Playwright interactions. The application was loaded as browser module blobs in an in-memory page because direct navigation to the local server was blocked by this environment; an in-memory `localStorage`-compatible shim was used for project state. A separate Node HTTP smoke test passed for the local backend route.
- No uncaught JavaScript page errors were recorded.

## Restaurant — full seven-stage journey

### Paste and Label

- Created a fresh project through the actual Paste UI; the generated project name was `Restaurant website`.
- Extracted 40 scope items in the final run.
- The six assumed pages were represented together as one page-list requirement.
- Public menu item names, descriptions, prices and allergen information were separate keys with distinct details.
- Staff item creation, item editing, price updates, availability updates, reservation management and opening-hour changes were separate requirements with the staff-capability source sentence.
- The five original exclusions were represented independently: online payments, reservation deposits, takeaway ordering, home delivery and customer accounts.
- Table reservations were labelled `Online table reservations`; booking confirmation method remained the only booking decision open.
- The reservation form fields were separate: name, party size, date, time and email.
- WordPress platform and existing admin-area constraints were distinct.
- Client-provided final text, menu data, photographs and domain access were separate responsibility items. The final text responsibility appeared in the receipt.
- Review (15 April 2027) and launch (30 April 2027) were separate milestones, including the year.
- Payment at the restaurant, brand colours, temporary placeholders, hosting and maintenance received domain-specific classifications; no generic `Client statement` node was created for the explanatory “only major implementation decision” sentence.

### Graph

- The graph reported **14 scope dependencies** separately from **40 source links**.
- The map rendered 14 visible scope connections.
- Graph label color was measured as `rgb(23, 36, 61)`.
- The graph list used `overflow: visible` and `max-height: none`; no nested list scroll area remained.
- The booking-method inspector showed the original uncertainty quotation and, after Reply, a separate later client statement. The staff-availability item retained the actual staff-capabilities source sentence.

### Simulate

- Generated the two real booking alternatives: **Manual enquiry with staff confirmation** and **Live availability with immediate confirmation**.
- The plans had distinct deliverables, dependencies, acceptance criteria and risks, including staff workload, delayed confirmation, slot accuracy and double-booking concerns.
- The raw internal key `booking.method` was not shown in the user-facing simulation UI.
- Proposing Plan A created a pending proposal but did not mutate the original open scope item.
- The pending proposal retained its Plan A identity, implementation details and the original decision quotation as context; it did not claim that the proposed plan itself was a client quote.

### Reply

- Submitted the reconstructed client reply selecting live availability and immediate confirmation.
- Exactly one meaningful proposal was created: a resolution of the existing `booking.method` key.
- The old Plan A simulation proposal and its scenario were marked superseded.
- Existing exclusions, reservation fields, WordPress/admin constraints and staff capabilities were no-ops; unchanged pages, payment-at-restaurant, placeholders and deadlines did not become additions.
- Accepting the resolution changed the same booking decision to stated.
- The original uncertainty quotation remained the primary source. The later client reply was stored separately as supporting evidence and connected by a second `supported_by` edge.

### Baseline

- The baseline screen disclosed **2 unresolved decisions** and **28 stated requirements not yet approved** in this reconstructed fixture.
- Clicking Freeze before acknowledgement left the baseline count at zero and displayed a `Review and acknowledge` warning. After the checkbox was selected, V1 froze successfully. At least one item approval was also required.
- The receipt included the original booking-method quotation and the later reply as an additional source, distinct menu fields, distinct staff capabilities, final website text responsibility, exclusions and both kinds of graph relationships.
- Receipt Copy, Download and Print actions were exercised. Downloaded Markdown was inspected.

### Drift and Change Order

The reconstructed Drift message generated exactly **6 meaningful proposals**:

1. `payment.online` — partial exclusion reversal: online payments remain excluded except refundable reservation deposits for table reservations.
2. `payment.deposit` — exclusion reversal: refundable ₹500 reservation deposit permitted for table reservations only.
3. `page.private-dining` — new Private Dining page.
4. `reservation.dietary-preference` — new reservation form field.
5. `admin.dietary-preferences` — new staff ability to view/manage dietary preferences for each reservation.
6. `loyalty.accounts` — deferred to a future release.

Unchanged pages, remaining bill payment, live-availability decision, deadlines, WordPress platform, existing admin capabilities and the other exclusions were not proposed as new scope. The admin refinement preserved all six existing staff capabilities. The Drift summary showed 3 additions, 1 wording/exception refinement, 1 status reversal and 1 deferral, without double-counting the deposit reversal.

All six proposals were accepted in the browser run. The Change Order explicitly recorded **both** partial exclusion reversals, the three additions and the loyalty deferral. It showed no pending proposals and retained the two still-open responsibilities (hosting and maintenance). The online-payment item remained excluded with the deposit exception; the deposit item changed from excluded to stated. The original exclusion quotations and later change-request quotations were both preserved.

- The entire frozen V1 snapshot JSON was compared before and after the accepted Drift proposals; it was byte-for-byte equivalent after canonical JSON serialization.
- Change Order Copy, Download and Print actions were exercised; the downloaded Markdown was inspected.
- Editing a proposal and accepting the unchanged default wording did not create an edit event or falsely mark the proposal as edited.

## Responsive checks

- Homepage at 1440 × 900: document height was exactly 900 px; no vertical or horizontal overflow was measured. Navigation, headline, description, both CTAs, demonstration panels and trust/product information were visible in the viewport.
- Homepage at 390 px width: no horizontal overflow was measured; vertical scrolling remains available as expected.
- Workspace at 390 px width: no horizontal overflow was measured.

## Additional cross-domain browser journeys

A separate current-source Chromium run also created fresh conference and logistics projects. The conference project exercised event/session requirements, booking, exclusions, beta/launch dates and payment-plan resolution. The logistics project exercised accounts, SSO, MFA, shipment tracking, invoice downloads, support tickets, operational updates, invitation-only access, audit retention and resolution of an unfamiliar ERP-versus-data-service decision. Both browser journeys completed without uncaught page errors.

## Automated verification

- `npm test`: 48 tests passed, 0 failed.
- `npm run check`: passed.
- `npm run build`: passed; static frontend generated in `dist`.
- The automated suite includes restaurant, bakery, pottery, conference and logistics fixtures; decision resolution; no-op handling; source preservation; partial exclusion reversal; responsibility parsing; baseline immutability; proposal rejection/edit behavior; relationship generation; homepage structure; and deployment configuration.

## Boundaries — do not overclaim

- The original restaurant brief, Reply and Drift messages were not replayed byte-for-byte. The exact texts were not present in the accessible files; the reconstructed inputs are documented separately.
- The product remains a deterministic, local-first rules prototype. It has no Gemini, Groq or other LLM integration. It cannot guarantee semantic correctness for arbitrary free-form client messages or every industry.
- Browser testing was performed in Chromium only. Firefox, WebKit, assistive-technology checks, accessibility certification, penetration/security testing, multi-user behavior and production deployment are not certified.
- The in-memory browser harness is not a production-hosted end-to-end deployment test. The local backend HTTP route was covered by the automated smoke test.
- V1 immutability was verified. V2 was not frozen.
