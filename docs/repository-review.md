# Repository review — 2026-12-05

- Baseline: `7a2a455`; local source, tests, schema, permissions, CLI scripts,
  notification workflows, service worker, and dependency audit.
- No AWS accounts were inspected or changed. Backend tests mock AWS/AppSync;
  generated-schema assertions are not a deployed authorization test.
- This is a substantial remediation pass, not a claim that every possible defect
  or security risk is closed.

## Fixed findings

| Severity    | Finding                                                                                                                                                                | Remediation                                                                                                                                                                                                                                                                                                                |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| High        | Members could change/delete other cooks' ingredient rows or recipe links. Recipe edits deleted existing links before replacements succeeded.                           | New ingredient arrays live in the owner-authorized `Recipe.ingredients` JSON field and commit with the recipe. Legacy models are read-only for ordinary accounts; legacy reads remain compatible.                                                                                                                          |
| High        | The shared image prefix permitted overwriting/deleting another member's photographs.                                                                                   | New uploads use the caller's identity prefix; ordinary writes/deletes are entity-scoped. Existing images remain readable; admins retain management access.                                                                                                                                                                 |
| High        | Record owners could overwrite moderation flags and moderator attribution.                                                                                              | Field-level rules restrict moderation writes to admins/privileged backend resources.                                                                                                                                                                                                                                       |
| High        | Renaming deleted a profile before checking conflicts or confirming replacement creation.                                                                               | Update the existing row instead. GSI keys are mutable. Preserve ID, timestamps, moderation fields, and unrelated customization.                                                                                                                                                                                            |
| High        | Failed name/portrait/bio writes could be displayed and cached as successful; empty bios were omitted instead of cleared.                                               | Explicit saves await checked backend results before updating caches. Name/portrait share a write; errors preserve drafts; empty values are sent. Persist the name-change timestamp.                                                                                                                                        |
| Medium      | Many filtered list requests read only the first scan page.                                                                                                             | Follow all continuation tokens, including empty pages; reject loops and partial-error results. Use existing profile GSIs when available. Covers feeds, profiles, favorites, duplicate checks, legacy ingredients, comments, and backend moderation.                                                                        |
| Medium      | An unscoped favorites cache could be imported into a different account; legacy IDs could not be unsaved.                                                               | Stop importing/writing that cache; derive membership and totals from one paginated request, guard account transitions, use actual record IDs, and deduplicate pending writes.                                                                                                                                              |
| Medium      | A delayed shared-link response could reopen a recipe after navigation; hidden recipes were displayed through direct links.                                             | Cancel obsolete route resolution, reject hidden direct-link results, and preserve notes/new ingredient payloads. Detail failures are not cached as empty ingredient lists.                                                                                                                                                 |
| Medium      | Comment mutations ignored GraphQL errors, losing drafts or removing comments after failed deletes.                                                                     | Check mutation results, retain drafts/records, deduplicate writes, and show sanitized errors scoped to the active conversation.                                                                                                                                                                                            |
| Medium      | Draft writes cleared/rebuilt the complete IndexedDB store, losing concurrent changes and doing unnecessary work.                                                       | Use per-record read/write transactions, close connections, merge fallback records, tolerate legacy shapes, serialize autosaves, and wait for pending saves before publish/discard cleanup. Restore existing photos in unfinished edits.                                                                                    |
| Medium      | Cooking checks were overwritten when ingredients arrived asynchronously.                                                                                               | Restore progress when its recipe/content signature becomes available, not only on initial mount.                                                                                                                                                                                                                           |
| Medium      | Backend async failures escaped the declared result; moderation stopped after one page; audit AWSJSON was not serialized.                                               | Await actions inside the error boundary, paginate collections, bound write concurrency, serialize audit values, and align restored account flags.                                                                                                                                                                          |
| Medium      | Transfers trusted destination status only in the UI and could overwrite concurrent ownership changes during compensation.                                              | Validate destination moderation state in the backend, condition updates/compensation on the expected owner/attribution, and distinguish incomplete compensation from a successful rollback.                                                                                                                                |
| Medium      | Service-worker cleanup deleted unrelated origin caches and runtime caching included arbitrary same-origin GETs.                                                        | Restrict cleanup to `arcane-kitchen-*`, dev unregistration to this app's worker, and runtime caching to public asset paths. Keep cache writes alive with `waitUntil`.                                                                                                                                                      |
| Performance | Initial application code included full authentication forms and admin tools; author hydration re-fetched the feed; ingredient publishing made multiple writes per row. | Lazy-load forms/Backrooms, hydrate author metadata in memory, combine favorites reads, and save ingredients with the recipe.                                                                                                                                                                                               |
| Maintenance | Locked dependencies had published runtime advisories; backend handlers used SDK v2 and backend code lacked a separate CI type check.                                   | Refresh compatible dependencies, migrate deployed handlers to SDK v3/Node.js 22, move migration-only SDK v2/build-only Tailwind to dev dependencies, upgrade Vite to 7 with a compatible React plugin, and add backend types/production audit CI checks. Pin patched Handlebars over Amplify's exact generator dependency. |

## Measurements

- Baseline initial JS: **1,033.73 kB**, **299.83 kB gzip**.
- Updated initial JS: **703.94 kB**, **216.04 kB gzip**:
  about **32% less JS / 28% less gzip** on first load.
- Authentication forms and Backrooms now use separate, on-demand chunks.
- New recipes no longer require two writes per ingredient; loading their
  ingredients no longer requires join scans plus per-ingredient reads.
- These are build/request-count measurements, not a measured production latency
  or Core Web Vitals claim. The main bundle still exceeds Vite's 500 kB warning.

## Deployment and compatibility

### Deployment synthesis correction

- A local synthesis of merged PR #118 reproduced
  `InvalidStorageAccessPathError`: `recipe-images/*` cannot be a prefix of
  `recipe-images/{entity_id}/*`. Type checks and schema-only tests did not instantiate
  the storage construct.
- Owner-scoped uploads now use the disjoint `recipe-uploads/{entity_id}/*` rule;
  legacy `recipe-images/*` reads and admin management remain available. No existing
  image keys need to be rewritten.
- CI now runs `npm run check:backend:synth` against the full backend with dummy
  context and credentials disabled. This is an offline compile/assembly check,
  not a deployed integration test.
- Amplify Hosting selects Node.js 24, installs once with `npm ci`, and caches npm
  downloads rather than reusing a potentially stale `node_modules` tree.

1. Use Node.js 24 for development/CI; Vite 7 requires 20.19+ or 22.12+.
2. Deploy the updated Amplify data/storage/function definitions and regenerate
   outputs together with the frontend. Review the infrastructure diff first.
3. `Recipe.ingredients` and `UserProfile.usernameUpdatedAt` are additive;
   historical recipe/profile rows need no destructive migration.
4. Reload old frontend tabs: the previous client depended on ingredient writes
   and flat image uploads that ordinary members can no longer perform.
5. Before production promotion, verify member/guest/admin read permissions,
   owner recipe creation/editing, a legacy-recipe edit, image uploads across two
   identities, blocked owner moderation writes, and admin mutations/audit logs
   against an isolated deployed backend.
6. Do not roll back only the frontend after restricting permissions. Prefer
   rolling forward; reopening shared write permissions restores the vulnerability.

## Still open — do not treat these as fixed

- **Backend visibility/ban enforcement:** native model read authorization still
  allows public recipe reads and authenticated comment reads irrespective of
  `isHidden`. UI filtering is not a confidentiality boundary. Existing tokens
  also need server-side account-state checks for immediate ban enforcement.
  This requires a deliberate resolver/read-write API design and deployed
  cross-account tests, not merely another frontend filter.
- **Atomic identity claims:** GSI availability checking is still check-then-write.
  Concurrent signups/renames can collide, and the name-change cooldown remains
  a UI rule rather than server-enforced policy. A transactional handle registry
  and server-side mutation boundary are follow-ups.
- **Atomic admin operations:** conditional compensation is safer but multi-record
  transfers/moderation and their audit entries are not one transaction. Lambda
  timeout/retry/idempotency behavior still needs a transaction/job design.
- **Development-toolchain advisories:** `npm audit --omit=dev` reports zero
  vulnerabilities after this pass. The full audit still reports **62**
  development/build-tool findings (1 low, 21 moderate, 40 high, 0 critical),
  including bundled Amplify dependencies, the migration CLI's SDK v2, and the
  older ESLint ecosystem. Some have no upstream fix; others require separate
  major migrations. No blanket `--force`, incompatible global overrides, or
  audit suppression was used. Recheck counts as the advisory database changes;
  keep previews loopback-only and do not process untrusted templates/configuration
  with the toolchain.
- **Further scale/maintainability:** the public-release branch adds bounded
  index/cursor browsing, targeted author/statistics hydration, and synchronous
  draft checkpoints. `RecipeBuilder.tsx` remains large. Shared chronology
  partitions, sparse searches, count aggregation, real-device behavior, and
  storage limits still need measurement. See [the UI/pagination review](public-release-review.md)
  for its coordinated deployment gates; this does not close the native model
  authorization risks above.

## Verification

- PR #118's first CI run exposed missing bundled OpenTelemetry/CDK lock entries:
  all six jobs stopped at `npm ci`, before running their checks. The lockfile was
  repaired from a clean directory using CI's Node.js 24.22.3 / npm 11.19.1.
  Validate future lockfile changes with a clean install, not an existing dependency tree.
- Passed: **198** frontend/backend tests, **15** CLI tests, **14** notification
  tests, strict lint (zero warnings), backend types, production build, and
  `git diff --check`.
- Production dependency audit: **0** vulnerabilities (baseline: **39**).
- Browser smoke passed after the dependency/toolchain upgrades; no uncaught page
  errors or horizontal overflow at the tested desktop/phone sizes.

```bash
npm run lint:strict
npm run test:run
npm run check:backend
npm run check:backend:synth
node --test scripts/resolve-ampx-entry.test.cjs scripts/migrate-aws-account.test.cjs
python3 -m unittest discover -s scripts/notifications -p 'test_*.py' -v
npm run build
npm audit --omit=dev
git diff --check
```

- Regression coverage includes empty continuation pages, failed/colliding profile
  renames, unavailable name checks, atomic ingredient payloads, stale routes and
  account responses, comment failures, draft concurrency, delayed cooking-progress
  hydration, moderation paging, transfer conditions, schema authorization, and
  service-worker cache isolation.
- Chromium preview checks at 1440×1000 and 390×844: member profile save/reload,
  recipe publish/reload with ingredients, cooking-check persistence, lazy
  Backrooms loading, horizontal overflow, and uncaught page errors.
- Browser checks use fictional preview fixtures, not live AWS services.
