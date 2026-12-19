# Repair notes — 19 December 2026

This release updates the uploaded `BriefReady-Updated(2).zip` codebase in place. It does not replace the product with a new architecture.

## Repairs added during cross-verification

- Replayed the complete seven-stage restaurant workflow using a documented reconstructed fixture derived from the user's master QA register.
- Kept the public menu fields (names, descriptions, prices, allergens) separate and gave each a distinct user-facing detail.
- Kept staff menu-item creation/editing, price updates, availability updates, reservation management and opening-hour changes as separate requirements with the correct source sentence.
- Removed a false staff-photograph capability caused by a generic `content` keyword; temporary-placeholder copy no longer creates an admin capability.
- Removed the duplicate `Client-supplied final menu` node when the source only says the client provides menu data.
- Added a specific stated constraint for the restaurant's existing brand colours, distinct from an undecided design direction.
- Improved payment-at-restaurant recognition for both `Customers pay the remaining bill at the restaurant` and `The remaining bill will still be paid at the restaurant`; reaffirmations are no-ops.
- Recognised the existing WordPress admin-area constraint separately from the platform constraint and prevented its unchanged reaffirmation from creating a proposal.
- Preserved original source quotations when a later client reply resolves or refines an existing item. Later messages are stored as `supportingSources`, displayed in Label/Graph/receipt, and connected by separate provenance edges.
- Updated evidence checking to consider later settling support rather than treating the original uncertainty quote as the only evidence.
- Added a first-class partial exclusion reversal for online payments: the broad exclusion remains in place, but refundable reservation deposits for table reservations are an explicit exception.
- Kept the reservation-deposit exclusion reversal as a separate atomic proposal. The Change Order records both reversals explicitly.
- Fixed Drift's duplicate counting when one item has both a wording refinement and a status change. The deposit reversal now appears once, as a partial exclusion reversal.
- Kept the Change Order generated from the effective accepted scope: additions, deferrals, partial reversals, open decisions and pending proposals are separated.
- Proposal Edit now records an edit only if the wording actually changes. Accepting the unchanged default text does not create a false audit event.
- Added regression tests for the full reconstructed restaurant fixture, Reply, booking simulation, partial reversal, admin preservation, provenance retention and Change Order consistency.

## Other repairs retained

- Fixed page-list extraction for `must have Home, Menu... pages` wording.
- Split client-supplied final copy, menu data, photographs and domain access into distinct responsibility records.
- Added stable reservation form field keys for name, party size, date, time and email.
- Kept manual-enquiry versus live-availability choice OPEN until an explicit client selection.
- Added context-aware booking and payment simulation plans; proposed plans do not mutate live scope before acceptance.
- Superseded pending simulation hypotheses when a client explicitly resolves the underlying decision.
- Added stable human-review items for unrecognised claims, with a visible `HUMAN REVIEW REQUIRED` badge.
- Added domain dependencies for menu, booking, admin, customer-portal and event relationships.
- Separated graph dependency counts from source/provenance link counts; added 14 visible scope dependencies in the restaurant fixture.
- Increased graph-label contrast and removed nested graph-list scrolling.
- Tightened desktop homepage spacing to fit 1440 × 900; removed duplicate Projects navigation, replaced `0 LOGINS`, removed the unsupported price-comparison promise and clarified local-rules messaging.
- Baseline now exposes stated-but-unapproved requirements and requires acknowledgement of both open and unapproved items before freezing.
- V1 snapshot immutability was verified after accepting Drift changes.

## Verification results

- `npm test`: 48 tests passed, 0 failed.
- `npm run check`: passed.
- `npm run build`: passed.
- Chromium Playwright: full seven-stage restaurant workflow, plus fresh conference and logistics journeys; no uncaught JavaScript errors.
- Desktop 1440 × 900 homepage: 900 px document height, no page overflow.
- Mobile 390 px homepage and workspace: no horizontal overflow.
- Receipt and Change Order Copy, Download and Print actions were exercised.
- The full frozen V1 snapshot remained unchanged after accepted Drift proposals.

## Not certified

- The exact original restaurant Paste, Reply and Drift messages were not available in the accessible files. The browser run uses the reconstructed, documented fixture in `qa-test-fixtures-2026-12-19.md`; it is not a byte-for-byte replay of the original user messages.
- This remains a deterministic local-first prototype with no Gemini, Groq or other external LLM provider. It cannot guarantee semantic correctness for every arbitrary free-form client message.
- The in-memory Chromium browser harness is not a production-hosted end-to-end deployment test. A separate Node HTTP smoke test passed.
- Firefox, WebKit, assistive-technology testing, accessibility certification, penetration/security testing, multi-user behavior and production deployment are not certified.
- V1 immutability was tested; V2 was not frozen.


## Random-industry regression and root-cause repairs — 19 December 2026

- Replayed the Northside Community Learning Festival scenario through the browser UI across Paste, Label, Graph, Simulate, Reply, Baseline, Drift and Change Order. The current source build passes all 27 browser assertions with no uncaught JavaScript errors.
- Added a guard to the generic simulator: if an open decision does not contain two recoverable client-stated alternatives, simulation now stops with a clarification message instead of inventing a generic “simple vs configurable” choice. Existing typed decision templates and explicitly parsed alternatives continue to work.
- Added a regression test for this refusal-to-invent behavior.
- Root-cause review: earlier failures arose from (1) sentence-level extraction that depended on a small set of domain/wording rules, (2) non-atomic compound statements and exclusions, (3) candidate keys/details that did not line up across original brief and later reply, (4) weak semantic no-op detection for reaffirmations, and (5) generic simulation fallback that could manufacture options. Downstream Graph, Reply and Change Order errors were propagated consequences of upstream classification/reconciliation errors, not independent UI defects.
- Architecture guidance: keep extraction provenance and human review explicit; treat a valid JSON/object shape as insufficient evidence of semantic correctness; distinguish a client's message/command from an accepted scope-change event; keep the frozen baseline immutable and derive effective scope/change views from accepted changes only.

## Current verification boundary

- `npm test`: 52 passed, 0 failed.
- `npm run check`: passed.
- `npm run build`: passed.
- Chromium seven-stage random-industry scenario: 27/27 assertions passed; no uncaught JavaScript errors.
- This is a deterministic local-rules engine, not a general-purpose semantic AI extraction service. Passing these fixtures does not prove arbitrary wording, every industry, all dialects, or every mixed/ambiguous sentence. Unsupported or ambiguous claims must remain visible for human review; the product must not imply universal extraction accuracy.
