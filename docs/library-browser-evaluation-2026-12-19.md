# Public-library seven-stage browser verification — 19 December 2026

## Result

**34/34 browser assertions passed** in Chromium. The run exercised the actual frontend application modules and stylesheet in a browser page with an in-memory `localStorage` shim. Direct navigation to the local HTTP server was blocked by the environment (`ERR_BLOCKED_BY_ADMINISTRATOR`), so the modules were loaded as browser Blob modules instead. No uncaught browser errors were recorded.

## Scenario

Municipal public library management system. The original brief covers catalogue search, reservations, borrowing history, librarian issue/return/member/book-record workflows, email notifications, circulation reports and CSV export, staff SSO, public email registration, English and Marathi, an open automatic-versus-manual fine decision, two first-release exclusions, a 30 June 2027 deadline, and council-provided catalogue and hosting.

## Stage results

| Stage | Browser checks | Result |
|---|---:|---|
| Paste | 1 | PASS |
| Label | 8 | PASS |
| Graph | 3 | PASS |
| Simulate | 3 | PASS |
| Reply | 2 | PASS |
| Baseline | 6 | PASS |
| Drift / Change Order | 11 | PASS |
| Browser errors | 1 | PASS — none |

### Paste

- Created a fresh project through the Paste UI and analysed the original brief.
- Project title was `Municipal Public Library System`.
- The engine produced 22 scope items.

### Label

- Verified the catalogue, reservations, borrowing history, issuing, returns, Marathi and fine-decision items appear in the rendered Label UI.
- Verified both first-release exclusions appear: native mobile application and online payment gateway.
- The fine method remained an open decision before the client reply.

### Graph

- Graph health panel rendered.
- 22 graph nodes and 22 map cards rendered.
- No uncaught rendering errors.

### Simulate

- Fine-calculation decision appeared in the open-decision selector.
- Both Plan A and Plan B rendered.
- Manual calculation was present as an alternative.
- Proposing a plan created a pending simulation proposal without changing the live scope.

### Reply

- Submitted a client reply selecting manual fine entry.
- Exactly one resolution proposal was created; unchanged items were recorded as no-ops.
- The proposal was accepted and the existing decision resolved.

### Baseline

- Baseline screen and scope receipt rendered.
- Receipt included the fine decision and both exclusions.
- Receipt download produced `briefready-scope-receipt.md`.
- Baseline freeze succeeded after the approval workflow; V1 was created.

### Drift / Change Order

- Submitted a waitlist addition, SMS future-release deferral and a compound unchanged-scope/deadline statement.
- Exactly two proposals were produced: the waitlist addition and SMS deferral.
- No false `Project milestone` addition was produced from the unchanged deadline statement.
- Accepted the waitlist and deferred SMS.
- Drift counter displayed one deferred item.
- Change Order recorded the accepted waitlist and SMS deferral separately, with no pending proposals.
- Change Order download produced `briefready-change-order.md`.

## Defects found and repaired during this run

1. **P1 — Drift screen crashed:** `renderDrift()` referenced `modifiedOnly` without defining it. Fixed by deriving wording-only changes from `summary.modified` while excluding keys already represented in status changes.
2. **P1 — false milestone proposal:** the compound sentence `All existing requirements, exclusions and the 30 June 2027 deadline remain unchanged.` was treated as a generic project milestone. Added a no-change statement rule and a regression test so it is ignored as reaffirmation rather than new scope.
3. **P2 — deferred counter under-reported:** accepted client deferrals were included in the Change Order but not the Drift summary counter/list. The Drift UI now includes post-baseline deferred proposals in its deferred count and visible summary.

## Automated verification after repairs

- `npm test`: 55 passed, 0 failed.
- `npm run check`: passed.
- `npm run build`: passed.

## Boundary

This establishes a successful Chromium browser journey for this specific public-library scenario on the tested desktop viewport. It does not certify arbitrary industries, all possible client wording, Firefox/WebKit, accessibility, security, multi-user behavior or a production-hosted deployment.
