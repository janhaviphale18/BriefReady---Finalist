# Architecture and domain model

## Product structure

The repository is split into a static browser frontend and a minimal Node/serverless health adapter. The browser owns the project aggregate and persists it in `localStorage`; no project payload is sent to the health endpoint.

## Seven-stage workflow

- **Paste:** stores the complete original client message.
- **Label:** extracts atomic scope items and keeps their exact source quotations.
- **Graph:** displays scope nodes, their dependencies and the source-message relationships in the inspector.
- **Simulate:** compares Plan A and Plan B only for an open decision.
- **Reply:** reconciles a client reply into proposals without applying them automatically.
- **Baseline:** freezes an immutable snapshot and receipt.
- **Drift:** compares the live graph with the selected baseline and keeps accepted changes separate from pending proposals.

## Project aggregate

A project contains `messages`, `items`, `edges`, `scenarios`, `proposals`, `baselines` and `events`.

- Each client-backed item has a stable semantic key, human title, status, approval state, source-message ID and exact quote offsets.
- `supported_by` edges attach a scope item to the client message it came from.
- `depends_on`, `produces` and `requires_test` edges describe scope dependencies or accepted simulation outcomes.
- `createDomainEdges()` adds only explicitly grounded relationships when the related nodes exist and is idempotent.
- `relationshipLabels()` resolves endpoint IDs to readable item/message names for the inspector and receipt.

## Status and approval

Types and statuses are separate. Types include `context`, `requirement`, `decision`, `exclusion`, `deferred`, `deliverable` and `acceptance_criterion`. Statuses include `stated`, `open`, `excluded` and `deferred`. Approval is `unapproved` or `approved`.

A stated item is not agreed scope until a human confirms it. Exclusions and deferrals do not become positive deliverables.

## Evidence boundary

The current engine uses deterministic rules and templates. The quote-found flag confirms stored quotation presence; a separate rule-based evidence check can indicate unsupported wording or require review. It does not make a general semantic guarantee and is not an LLM verifier.

## Baselines and history

A baseline stores a deep snapshot of items, relationships and source messages. Drift updates only the live graph after acceptance. Rejection and deferral events keep their own outcome and source metadata. A new baseline is disabled when the live scope and relationships match the latest snapshot.

## Deployment

The source frontend is in `frontend/`; `scripts/build.mjs` copies it into generated `dist/`. The local server in `backend/server.mjs` serves the frontend and provides `/api/health`. The Vercel function in `api/health.js` and Netlify function in `netlify/functions/health.mjs` expose the same stateless health payload.

The backend adapters do not implement accounts, a database, collaboration or server-side project storage.
