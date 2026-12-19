# Release work log

## Correctness and relationship fixes

- Prevented the selected dashboard architecture reply from emitting a duplicate admin-area proposal.
- Made explicit `remain excluded` statements resolve to atomic exclusions.
- Split continued undecided responsibility statements into hosting, maintenance, privacy-policy and page-copy items.
- Suppressed no-change acknowledgements and explicit all-other-requirements-unchanged statements.
- Added key-aware no-op handling for confirmed capabilities, counter payment and date facts, including separate review, promotion and launch milestones.
- Added idempotent dependencies for collection ordering, loyalty programme/accounts/reward actions, staff reward management, order confirmation recipients and admin architecture.
- Added readable endpoint labels and visible SVG relationship paths in Graph.
- Kept source quotation presence distinct from heuristic semantic review and human approval.
- Made unchanged baseline freezes unavailable and improved receipt relationship labels.
- Added source quote and decision outcome metadata to rejected/deferred proposal audit events.
- Included open decisions and pending (not accepted) proposals separately in the change-order draft.
- Preserved the homepage composition and semantic HTML/CSS implementation; corrected the trust line so it does not imply an external AI provider runs.

## Deployment structure

- Split source into `frontend/` and `backend/`.
- Added static build output at `dist/`.
- Added Vercel and Netlify health adapters and configuration.
- Kept project storage browser-local; the health adapters do not receive project data.

## Final automated validation

- `npm run check` passed.
- `npm test` passed: 33 tests, 0 failures.
- `npm run build` passed and produced `dist/`.
- A local HTTP smoke test verified the homepage, application module and `/api/health` route return HTTP 200.
- Manual cross-browser, hosted-provider deployment and cloud persistence tests were not performed. The current release remains a local-first prototype.
