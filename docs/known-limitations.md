# Known limitations

This release is a local-first prototype, not a production multi-user SaaS.

1. Extraction and plan generation use deterministic local rules and templates. There is no Gemini, Groq or other external LLM integration.
2. Evidence review is heuristic. A quotation can be found without proving semantic support; complex claims still need human review.
3. The extraction taxonomy is still bounded. The added restaurant, conference and logistics cases improve coverage, but arbitrary industries, compound legal/contract language and unfamiliar domain vocabulary can still require manual review.
4. Projects are stored in browser `localStorage`. Clearing browser data can remove projects unless a `.briefready.json` export was saved.
5. There is no account system, cloud database, team collaboration, authentication, role management or multi-device sync.
6. The backend/serverless functions expose a health endpoint only; no project content is sent to them.
7. The graph draws explicit scope-dependency and accepted simulation edges. It is a structured node map, not a force-directed graph with pan/zoom/minimap.
8. Undo/redo is session-local and is not persisted across reloads.
9. Project export/import validates structure and endpoints but is not a signed or trusted multi-tenant interchange format.
10. A Chromium Playwright evaluation covered the reconstructed restaurant seven-stage journey and fresh conference/logistics projects. The exact original restaurant Paste/Reply/Drift messages were not available, so the test inputs are documented reconstructions rather than byte-for-byte originals. The browser modules ran in an in-memory page because direct local-server navigation was blocked in this environment; a separate Node HTTP smoke test passed. This is not cross-browser/device QA; Firefox, WebKit, assistive-technology checks, penetration testing, accessibility certification and production operations review remain outstanding.

## Before a production SaaS release

- Introduce provider-backed extraction with strict schema validation, but keep deterministic safety checks and clear provider provenance.
- Build a broad evaluation corpus and measure precision/recall for requirements, exclusions, dates, responsibilities, contradictions and partial reversals.
- Add authenticated APIs, tenant-isolated persistent storage, roles, collaboration, server-side authorization, backups and concurrency handling.
- Expand the labelled evaluation corpus and use a provider-backed language model for broader semantic extraction; validate its output against deterministic constraints and human approval.
- Add server-side input validation, rate limits, audit integrity, operational monitoring and a security/privacy review.
- Run full Playwright journeys and accessibility checks across major browsers and viewport sizes.
