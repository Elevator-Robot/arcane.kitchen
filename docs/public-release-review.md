# Public-release UI and pagination review

- Branch: `feat/public-release-ui`, based on `2fdd27e`.
- Local fictional guest/member/admin data only. No AWS account was inspected,
  mutated, or deployed during this review.
- This is a release-quality remediation pass, **not approval to launch**. The
  deployed-service gates below remain mandatory.

## Changes

- Kept the parchment, Almendra/Fraunces typography, illustrated Sanctuaries, and
  food-first layouts. Removed promotional slogans from pages, metadata, startup,
  recovery, and cooking screens, including the header's “Pull up a chair.”
- Improved muted-text contrast, reading sizes, touch controls, mobile Backrooms
  labels, long-text wrapping, and visible keyboard focus.
- Emporium cards share content-row tracks with time/save metadata always at the
  bottom. Edit/Delete controls overlay the photo instead of adding an owner-only
  bottom row; ownership and delete confirmation cannot shift content.
- Saved hearts retain their filled icon without a tinted selection background or
  border; Emporium hearts also remain unboxed on hover.
- The page scroll surface includes both outside gutters. Build uses one native
  page scroll instead of competing form/preview boxes; its untitled left-hand
  section rail connects Essentials, Ingredients, and Method with downward arrows
  aligned to their form headings. Jumps focus fields, and persistent actions
  cannot cover the form. The
  preview has no generic title, eyebrow, or subtitle. Native
  controls, horizontal gestures, zoom, and modal isolation remain intact.
- Dialogs isolate background controls, contain/restore focus, support nested
  image overlays, and handle Escape even after native authentication transitions.
- Authentication uses one autofill-compatible confirmation field, one
  confirmation heading, and readable resend/error controls.
- The editor has persistent publish/discard actions, explicit save feedback,
  required method steps, guarded draft replacement, validated photo decoding,
  and synchronous refresh/unmount checkpoints. Discard requires confirmation.
- Startup renders immediately, bounds configuration fetching to 15 seconds, and
  retains static recovery for failed module loading. iOS installation preferences
  tolerate unavailable storage; the PWA no longer forces portrait orientation.
- Profile request failures retain matching cached content or offer a distinct
  retry surface; successful empty lookups alone show Profile not found.
- Fonts are self-hosted without Google Fonts requests. Their original OFL notices
  and license ship at `/licenses/fonts.txt`.

## Pagination design

| Collection                          | Read path                                                         | UI                                                        |
| ----------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------- |
| Emporium                            | Recipe chronology index; backend word/tag/author filters          | 24 recipes, Load more                                     |
| Cook profile                        | Owner chronology index; pin resolved independently                | 24 recipes, Load more                                     |
| Saved                               | Viewer-derived favorite-user index, batched recipe resolution     | 24 recipes, Load more                                     |
| Comments                            | Recipe chronology index, visible roots only                       | Five roots, Load more comments                            |
| Replies                             | Parent chronology index; visible same-recipe root required        | Ten replies, View/Load more replies                       |
| Backrooms recipes/comments/activity | Chronology indexes; admin claim required                          | Ten rows, Previous/Next                                   |
| Backrooms users                     | Cognito cursor plus indexed profile hydration                     | Ten rows, Previous/Next                                   |
| Transfer destinations               | Independent admin-user search cursor                              | 20 candidates, Load more cooks                            |
| Pinned-recipe choices               | Independent session-owner recipe cursor                           | 24 choices, Load more recipes                             |
| Legacy ingredients                  | `recipeIngredientsByRecipe` index                                 | Complete recipe details; four concurrent ingredient reads |
| Save counts                         | Indexed `COUNT`, per displayed recipe; viewer membership IDs only | Unknown is `—`; retry on failure                          |

- `browseCollection` returns at most 24 items and evaluates at most four source
  pages for each browse action. A sparse search can return no items **with a
  continuation**; the UI offers Continue searching instead of false “no results.”
- Save/owned-recipe counts exhaust their indexed count pages, reject repeated
  cursors, and fail honestly above their 100-page safety bound. They do not return
  a partial total as a complete answer.
- All private/admin requests derive authorization from AppSync identity, not a
  caller-supplied owner/group. Cursors bind to account, collection, filters, page
  size, and order. Invalid/non-advancing cursors fail instead of looping.
- Public results use field allowlists. Public recipe/comment reads filter
  moderation state and relevant author state on this API path.
- Lists deduplicate overlapping/retried records by actual IDs. Account changes
  discard private membership and stale responses. Saved lists are not restricted
  to recipes already loaded in the Emporium.
- Profile counts are unknown until that collection loads and use `+` for partial
  collections. Community cook counts explicitly describe loaded recipes.
- Maintenance reads are separate async iterators: duplicate validation and
  explicit name changes stream owner-index pages. Initial login does not drain
  the recipe collection.
- Old model-only adapters exist solely for unit tests. Production must not
  silently substitute a complete model scan when the new query is unavailable.

### Limits to understand

- Search filters a bounded set of index results on the backend; this is not a
  full-text search service. Very sparse searches may require several Continue
  searching actions. The shared chronology partition and exact per-recipe counts
  need production load measurement before claiming large-scale performance.
- DynamoDB GSIs are eventually consistent. Concurrent changes can move list
  boundaries; this is not snapshot pagination. Refresh reconciles the collection.
- Local previews model UI behavior, not AWS index consistency, throttling, IAM,
  Cognito pagination ordering, or AppSync payload limits.
- Browser storage can be disabled or exhausted, especially by large draft
  photographs. Save failures are shown; local drafts are not cloud backups.

## Verification workflow

- [Representative visually reviewed captures](screenshots/public-release/README.md)
  include the mixed-owner card alignment requested during the review.

### Verified locally — 2026-12-05

- Clean `npm ci` passed with Node.js **24.22.3** / npm **11.19.1** and the final
  lockfile. Four missing nested Amplify/OpenTelemetry lock entries were restored
  without changing their versions.
- **237** frontend/backend unit tests, **15** CLI tests, and **14** notification
  tests passed.
- **67** Playwright journeys passed across five widths, with no axe violations
  in checked states, uncaught page errors, or external-service requests.
  Three duplicate palette runs are intentionally skipped: all nine palettes are
  reviewed at desktop and the narrowest phone width instead.
- Strict lint, frontend/backend/browser TypeScript checks, production build,
  offline backend synthesis/index assertions, and `git diff --check` passed.
- Production dependency audit: **0** vulnerabilities. The clean install still
  reports **62 development/build-tool advisories** (1 low, 21 moderate, 40 high).
- Initial JS is **721.92 kB / 221.51 kB gzip**; Vite's large-chunk advisory remains.
  This is a build measurement, not production latency or Core Web Vitals evidence.
- Local verification predates GitHub CI; review the PR checks before merging.
  No manual AWS deployment or live account verification was performed.

### Reproduce

```bash
npm ci
npm run lint:strict
npm run test:run
npm run check:backend
npm run check:backend:synth
npm run check:browser
node --test scripts/resolve-ampx-entry.test.cjs scripts/migrate-aws-account.test.cjs
python3 -m unittest discover -s scripts/notifications -p 'test_*.py' -v
npm run build
npm audit --omit=dev
npx playwright install chromium
npm run test:browser
git diff --check
```

- On this Linux workstation, use
  `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:browser`.
- Playwright checks 1440×1000, 1024×1000, 768×1024, 390×844, and 320×740.
  Screenshots and axe WCAG A/AA results attach to `playwright-report/`; failure
  traces remain in `test-results/`. CI retains these artifacts for 14 days.
- Journeys cover discovery, sorting/filtering, complete recipes and cooking
  progress, nested lightboxes, editor recovery/publishing, public/private
  profiles, all customization dialogs, authentication/recovery/code forms,
  pagination, admin transfers/moderation/curation, errors, offline/startup recovery,
  and the iOS installation hint.
- Additional desktop/narrow checks cover every sign palette, both artwork color
  schemes, reduced and normal motion, missing images, long unbroken text, and
  keyboard-sized viewports. Tests block production and third-party requests.
- Gutter journeys wheel up/down from both viewport edges across Emporium,
  profiles, Saved, Backrooms, and Build, and verify dialog scroll isolation.
  Save-control assertions require a filled heart without a selection box.
- Automated screenshots must still be visually inspected. Full-page captures do
  not include hidden portions of nested scrollers: explicitly scroll the editor,
  recipe, Backrooms, user table, and selectors to inspect their lower content.
- Emulated touch/short viewports are not real-device Safari or screen-reader
  certification. A clean axe scan does not prove complete accessibility.

## Coordinated rollout — required before launch

1. Review/synthesize the infrastructure diff. The additive GSIs extend the
   existing `Custom::AmplifyDynamoDBTable` resources, not replacement tables;
   schema-defined indexes/attributes are preserved. Amplify's table manager
   sequences GSI updates. The offline assembly check asserts the expected indexes.
2. In an isolated deployed environment, verify that legacy/imported Recipe,
   Favorite, Comment, and AdminAuditLog rows have valid `createdAt` values and the
   collection rows have the correct `__typename`. Sparse GSIs omit missing keys.
   Inventory/backfill, if necessary, needs a separately reviewed mutation plan.
3. Deploy schema, function/IAM/index changes, generated outputs, and frontend
   together. Wait for indexes to be ACTIVE and verify coverage before promotion.
   Reload old browser tabs. No deployment was performed by this review.
4. Verify guest/member/admin reads and denied cross-owner/admin requests, native
   email and Google authentication, confirmation/recovery, two-identity photo
   uploads, legacy recipe edits, saved membership, large sparse searches, real
   Cognito pages, comment/reply visibility, and admin operations/audit.
5. Measure request counts, latency, throttling, image delivery, payload limits,
   keyboard behavior on real phones, and installed/offline PWA behavior.
6. Roll back a failed frontend promotion with its matching outputs/API version.
   Do not casually remove indexes or reopen old shared write permissions. Prefer
   retaining additive backend resources and rolling forward.

## Remaining release risks

- Native model reads/writes still need comprehensive server-enforced
  moderation/ban policy. Filtering in `browseCollection` does **not** restrict
  direct `Recipe.get`, native lists, or existing valid tokens.
- Username uniqueness/cooldown remain non-atomic/client-enforced respectively.
- Multi-record admin mutations and audit entries are not one atomic transaction.
- The production bundle remains larger than Vite's advisory threshold.
- Development/build-tool dependency advisories remain; a clean production-only
  audit must not be described as a clean full toolchain audit.
- See [repository review](repository-review.md) for these backend/toolchain risks.
