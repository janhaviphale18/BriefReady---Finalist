# Master QA issue matrix — 19 December 2026

**Source:** User-provided `BriefReady — Complete QA Issue Register` (all issue IDs retained).

**Result:** All 70 registered issue IDs have a corresponding repair and a passing regression/browser check on the reconstructed restaurant fixture. This is not a claim that the exact original restaurant messages were replayed: their verbatim contents were unavailable. The exact regression fixture used is in `qa-test-fixtures-2026-12-19.md`. The status column therefore means **verified against the documented acceptance criterion on the reconstructed fixture**, not verified against the missing original text.

## Homepage

| ID | Priority | Result | Verification evidence |
|---|---:|---|---|
| HP-01 | P2 | PASS | Desktop screenshot shows the supporting paragraph balanced over three lines; `scope,` is not isolated. |
| HP-02 | P2 | PASS | Workspace/Projects switcher has one Projects link; right CTA is Open workspace, not a duplicate Projects link. |
| HP-03 | P2 | PASS | `0 LOGINS` replaced with `NO ACCOUNT REQUIRED`. |
| HP-04 | P2 | PASS | Technical phrase replaced with ordinary-language trust copy: requirements stay visible and the user approves changes. |
| HP-05 | P1 | PASS | Unsupported price-comparison tagline removed; new tagline makes no pricing promise. |
| HP-06 | P1 | PASS | At 1440 × 900, document height is exactly 900 px with no vertical/horizontal overflow; mobile homepage has no horizontal overflow at 390 px. |

## Stage 1 — Paste

No issue ID was recorded for Paste in the master register. The actual Paste UI was used to create the reconstructed restaurant project; the full seven-stage journey completed.

## Stage 2 — Label

| ID | Priority | Result | Verification evidence |
|---|---:|---|---|
| LBL-01 | P1 | PASS | Project title generated as `Restaurant website`, not `Untitled project`. |
| LBL-02 | P1 | PASS | Online payments, reservation deposits, takeaway ordering, home delivery and customer accounts are five independent exclusions. |
| LBL-03 | P1 | PASS | Public-facing Menu content is separate from staff/admin capabilities. |
| LBL-04 | P1 | PASS | Dish names, descriptions, prices and allergen information are four distinct keys with distinct details. |
| LBL-05 | P1 | PASS | Add items, edit items, update prices, update availability, manage reservations and change opening hours are six distinct staff requirements. |
| LBL-06 | P1 | PASS | “This is the only major implementation decision…” is treated as explanatory context, not an additional open decision. |
| LBL-07 | P1 | PASS | Review by 15 April 2027 and public launch by 30 April 2027 are separate dated milestones. |
| LBL-08 | P2 | PASS | Existing WordPress platform and existing WordPress admin area are distinct constraints, not generic client statements. |
| LBL-09 | P2 | PASS | Final website text, menu data, photographs and domain access are separate responsibility items; final text appears in the receipt. |
| LBL-10 | P2 | PASS | Payment-at-restaurant, brand colours, hosting and maintenance receive domain-specific classifications; no generic `Client statement` node is created. |
| LBL-11 | P2 | PASS | Reservation capability is titled `Online table reservations`, not `Booking / ordering capability`. |

## Stage 3 — Graph

| ID | Priority | Result | Verification evidence |
|---|---:|---|---|
| GPH-01 | P1 | PASS | Graph renders 14 visible scope-dependency connections in the restaurant fixture. |
| GPH-02 | P1 | PASS | Health label distinguishes 14 scope dependencies from 40 source/provenance links. |
| GPH-03 | P1 | PASS | Booking decision retains the original uncertainty quote and later reply as a separate supporting source; both source edges are present. |
| GPH-04 | P1 | PASS | Explicit live-availability reply resolves the original `booking.method` key. |
| GPH-05 | P2 | PASS | No generic `Client statement` nodes are produced for the tested restaurant fixture. |
| GPH-06 | P2 | PASS | Graph list uses `overflow: visible` and `max-height: none`; nested scrolling is removed. |
| GPH-07 | P1 | PASS | Staff availability node retains the staff-capabilities source sentence, not the booking-method uncertainty sentence. |
| GPH-08 | P1 | PASS | Explanatory “only major implementation decision” sentence does not persist as a generic open decision. |

## Stage 4 — Simulate

| ID | Priority | Result | Verification evidence |
|---|---:|---|---|
| SIM-01 | P1 | PASS | Plans are the actual alternatives: manual enquiry with staff confirmation vs live availability with immediate confirmation. |
| SIM-02 | P1 | PASS | Deliverables are specific to each booking implementation, including enquiry form, staff inbox, live calendar and slot reservation. |
| SIM-03 | P1 | PASS | Dependencies address staff response ownership, reservation fields, slot accuracy and availability management. |
| SIM-04 | P1 | PASS | Acceptance criteria are expressed as testable customer/staff outcomes. |
| SIM-05 | P2 | PASS | Raw key `booking.method` is not displayed in the simulation UI. |
| SIM-06 | P2 | PASS | Risks include staff workload, delayed confirmations, availability accuracy, slot management and double bookings. |
| SIM-07 | P1 | PASS | Proposing Plan A leaves the live `booking.method` item OPEN until an explicit acceptance. |
| SIM-08 | P1 | PASS | Pending proposal retains the original decision quotation as context; the plan itself is not falsely marked as client-quoted evidence. |
| SIM-09 | P1 | PASS | Reply proposal displays `SIMULATION PLAN A`, plan title, decision, deliverables, dependencies, acceptance criteria and risks. |

## Stage 5 — Reply

| ID | Priority | Result | Verification evidence |
|---|---:|---|---|
| RPY-01 | P1 | PASS | Live-availability selection produces one resolution proposal against the existing `booking.method` key. |
| RPY-02 | P1 | PASS | Old Plan A proposal and its scenario are marked superseded after the client chooses live availability. |
| RPY-03 | P1 | PASS | All five existing exclusions are no-ops; none reappear as additions. |
| RPY-04 | P1 | PASS | Name, party size, date, time and email are no-ops when repeated. |
| RPY-05 | P1 | PASS | WordPress platform/admin area and six existing staff capabilities are no-ops when reaffirmed. |
| RPY-06 | P2 | PASS | Existing pages, restaurant payment arrangement, placeholders, deadlines and undecided hosting/maintenance do not become additions. |
| RPY-07 | P2 | PASS | `No other scope changes requested` is ignored as context. |
| RPY-08 | P2 | PASS | Tested restaurant requirements receive domain-specific labels; no generic client-statement node is created. |

## Stage 6 — Baseline

| ID | Priority | Result | Verification evidence |
|---|---:|---|---|
| BSL-01 | P1 | PASS | Receipt title is `Restaurant website`. |
| BSL-02 | P1 | PASS | Booking confirmation method is resolved to live availability before V1 is frozen. |
| BSL-03 | P1 | PASS | Public menu names, descriptions, prices and allergen information are distinct receipt entries. |
| BSL-04 | P1 | PASS | Staff operations are separate receipt entries and are not bundled into Menu content. |
| BSL-05 | P1 | PASS | Review and launch dates are separate receipt entries with the correct dates/year. |
| BSL-06 | P2 | PASS | `Client supplies final website text` appears in the receipt. |
| BSL-07 | P2 | PASS | No generic `Client statement` labels appear in the tested receipt. |
| BSL-08 | P2 | PASS | Reservation capability is labelled `Online table reservations`. |
| BSL-09 | P1 | PASS | Freeze screen explicitly displays the unapproved stated-requirement count; reconstructed fixture showed 28. |
| BSL-10 | P1 | PASS | Freeze requires explicit acknowledgement of open and unapproved items; V1 was frozen only after acknowledgement. |
| BSL-11 | P1 | PASS | Receipt contains both `supported by` provenance links and meaningful `depends on` scope relationships. |

## Stage 7 — Drift and Change Order

| ID | Priority | Result | Verification evidence |
|---|---:|---|---|
| DRF-01 | P1 | PASS | Introductory “few updates” sentence produces no proposal. |
| DRF-02 | P1 | PASS | “Existing six pages must remain unchanged” produces no proposal. |
| DRF-03 | P1 | PASS | Refundable ₹500 deposit is an exclusion reversal, not an ordinary addition. |
| DRF-04 | P2 | PASS | Remaining bill paid at the restaurant is a no-op. |
| DRF-05 | P1 | PASS | Online-payment exclusion is narrowed to retain the general exclusion while allowing refundable reservation deposits for table reservations; the deposit exclusion is separately reversed. |
| DRF-06 | P1 | PASS | Dietary preference field is a named reservation-form requirement, not a generic statement. |
| DRF-07 | P1 | PASS | Staff dietary-preference management is an additive requirement; existing menu, price, availability, reservation and opening-hour controls remain intact. |
| DRF-08 | P1 | PASS | Live availability and immediate confirmation reaffirmation is a no-op. |
| DRF-09 | P1 | PASS | Unchanged review and launch deadlines produce no additions or changes. |
| DRF-10 | P2 | PASS | Loyalty accounts are deferred to a future release. |
| DRF-11 | P2 | PASS | “All other existing requirements remain unchanged” produces no scope item. |
| DRF-12 | P2 | PASS | Exactly six meaningful proposals are produced for the six real changes; no-op repetitions are suppressed. |
| DRF-13 | P1 | PASS | Booking method is resolved in Reply and is not left open in the accepted Change Order. |
| DRF-14 | P1 | PASS | Original online-payment and deposit exclusions are retained as source records; later support records the partial online-payment exception and deposit reversal. |
| DRF-15 | P1 | PASS | Existing admin capabilities remain present after the dietary-preference refinement; no destructive overwrite occurs. |
| DRF-16 | P1 | PASS | Change Order explicitly records both the online-payment exception and reservation-deposit reversal as partial exclusion reversals. |
| DRF-17 | P2 | PASS | Opening Edit and accepting unchanged wording creates no edit audit event and does not mark the proposal as edited. |

## Final scope consistency checks

- Accepted Drift proposals: 6; pending proposals after acceptance: 0.
- Change Order: 3 additions, 1 future deferral, 2 partial exclusion reversals.
- Online payments remain excluded except refundable reservation deposits for table reservations; takeaway, home delivery and customer accounts remain excluded.
- The frozen V1 snapshot was compared before and after accepted Drift changes; the complete snapshot remained unchanged.
- V2 was not frozen.

## Remaining verification boundary

The matrix does not certify the missing original restaurant text byte-for-byte, arbitrary unseen messages, LLM-level semantic accuracy, Firefox/WebKit, assistive technology, security, multi-user behavior or production deployment. The app remains a deterministic local-first prototype without an external LLM provider.
