# AGNET

This file is the always-current quick guide for AI/code agents working in this repo.

## Rule 1

When the project changes, update this file in the same PR.

## When AGNET.md must be updated

- New or changed product behavior
- Backend/data model changes
- Auth or permission changes
- Deployment/infrastructure workflow changes
- New contributor or review process changes
- License or legal changes
- New dev-only features that affect the development workflow

## Recipe Data Structure

Recipes now include a `utensils` field (array of strings) for kitchen tools needed:

- Displayed in recipe previews as a bulleted list
- Included in recipe fingerprint for deduplication
- Optional (empty if not provided)

Recipe identity fields:

- `Recipe.ownerId` is the authoritative owner and authorization key
- `Recipe.createdBy` is denormalized display metadata and must match the owner's `@username`
- Recipe creation, edits, username changes, and ownership transfers synchronize `createdBy`

Ingredient storage:

- New publishes and edits store `{ name, amount, unit }[]` as JSON in `Recipe.ingredients`, atomically with the recipe. `src/utils/recipeIngredients.ts` reads that field first; null uses the `recipeIngredientsByRecipe` index with four concurrent ingredient reads. Scan fallbacks exist only for old unit-test mocks.
- Legacy `Ingredient`/`RecipeIngredient` records remain readable but are writable only by admins. Deploy the schema and regenerate outputs together with the frontend; old frontend tabs must reload before editing.

UserProfile login reconciliation:

- On every successful login, the backend `UserProfile` row is checked first and wins over Cognito/local cache values
- Cognito attributes seed a `UserProfile` only when the backend row is missing
- Missing first-signup profiles receive one random preset avatar and keep it until changed

Authentication submission:

- Custom sign-in and account creation requests are deduplicated while in flight so one attempt cannot send multiple confirmation codes
- Recipe ownership uses the Cognito subject (`sub`/`userId`), never the Cognito login username, when publishing or mutating recipes

## Local Preview

- Local previews can set `VITE_MOCK_PREVIEW=true` in ignored `.env.local`. The strip switches fictional guest/member/admin roles; Preview sign-in opens native authentication forms backed by local services, not Cognito. Model writes persist in tab-local `arcaneKitchen.previewData.v1`; login reconciles the restored profile. `src/dataClient.ts` loads fixtures before mounting. Production excludes previews; no Amplify outputs are needed locally. Fixtures/credits live in `src/preview/`.

## Release Review And Pagination

- Use plain functional copy, not promotional slogans. Almendra, Fraunces, and Nunito are self-hosted; distributed OFL notices are in `public/licenses/fonts.txt`.
- Production browsing requires `browseCollection`. `src/utils/browseCollection.ts` makes one cursor request per action; eager legacy-client paths are restricted to unit-test mocks. Sparse pages retain continuation, partial totals use `+`/“loaded,” and unavailable totals show `—`, not zero.
- `amplify/functions/browse-collections/handler.ts` checks session-derived owner/admin access. Public feeds hide moderated records/authors; replies validate their recipe and visible root. Public payloads use field allowlists. Native model visibility/ban enforcement remains a separate open risk.
- `amplify/paginationIndexes.ts` extends existing Amplify custom tables, preserving schema indexes. Chronological browsing depends on valid `createdAt` and `__typename`; verify legacy/imported rows and ACTIVE indexes before promoting the coordinated backend/frontend deployment. See `docs/public-release-review.md`.
- Community/profile/saved recipes load 24 at a time; Backrooms loads ten-row server pages. Comments load five roots, replies ten at a time; transfer and pin selectors paginate independently. Duplicate validation and explicit author renames stream owner-index pages; login does not scan recipes.
- `AccessibleDialog` isolates background siblings with reference-counted inert locks, contains/restores focus, locks body scrolling, and keeps Escape working after native form transitions. Nested dialogs must preserve the underlying modal.
- The editor requires a name, photo, ingredient, and method step. Image reads validate decoding and a 10 MB limit; failed reads retain the previous photo. Discard requires confirmation; editing another recipe cannot overwrite unfinished work. Pagehide/unmount checkpoints protect the debounce; storage quota failures remain possible.
- `npm run test:browser` runs fictional loopback Playwright/axe journeys at 1440, 1024, 768, 390, and 320px, blocks external requests, and captures screenshots. CI uploads reports/traces; local Chromium can use `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium`. These are not deployed-service or real Safari tests.

## Culinary Guild UI

- The visual direction is a living culinary guild: quiet parchment, ink/amethyst accents, Almendra branding, editorial food photography, and fine bookplate borders. `src/styles/guild.css` owns the responsive workspace compositions; shared theme tokens remain in `src/index.css` and `src/theme/`.
- `PageBanner` owns every page/profile artwork frame: the shared rail width, 200px height (180px below 640px), shared padding/title size/crop, and borderless 12px corners. Profile collections and Backrooms keep the same banner dimensions. The editor banner spans both desktop panes.
- Emporium remains search-first. Its community sidebar shows an admin-selected featured recipe and a concise Community cooks section with real recipe authors, loaded recipe totals, and profile links. A plain saved-collection/sign-in link sits below the cook list. The desktop feed uses three columns where space permits; phones use one.
- Feed, featured, and profile card photos share exact grid-track dimensions and the `ak-recipe-media` 16:10 frame. Profiles use four/three/two/one fixed columns at the shared desktop/tablet/phone breakpoints; short collections retain the same card width. Editor photos and admin thumbnails share the crop ratio. `RecipeImage` supplies a local CookingPot fallback; `CookAvatar` handles portraits and `formatRecipeTime()` formats stored `HH:mm` durations.
- Emporium cards share five CSS subgrid tracks: photo, attribution, title, description, and the bottom time/save footer. Owner-only Edit/Delete controls overlay the photo's top-right corner; they never add a content row or move metadata, including during delete confirmation.
- `RecipeCookingGuide` always shows ingredient/step checkboxes and the step-completion bar for members and guests, with no start/stop/reset panel. Checks are reversible and persist for the current tab in `sessionStorage`, scoped to the recipe and its current ingredients/instructions. Guest ingredient reads use `identityPool` authorization.
- `RecipeReadiness` is an untitled three-section rail: Essentials (name/photo), Ingredients, and Method. Connected downward arrows and shared CSS subgrid rows align its desktop markers with the actual form headings, including disclosure/field resizing; small screens use a compact vertical list. All sections remain editable, current/completed states are distinct, and field jumps respect reduced motion. Publish validation remains authoritative.
- Profiles keep recipes in a full-width shared grid. A pinned recipe appears first with a small Pinned recipe badge and the same image size. The note, sign, familiar, and quest placeholders live in one downward-expanding `ChefNote` disclosure, closed by default. It remembers each cook's expansion state for the current tab; collapsed content is inert, and portrait dialogs remain independent. Sign/familiar artwork shares matching 3:2 frames and matching picker dimensions.
- Emporium search, tag selections/colors, author selection, and sort order persist for the current tab through `src/utils/discoverPreferences.ts`, including refresh. UI preference storage failures fall back to usable in-memory state.
- See `docs/ui-design.md` for the design rationale and verification workflow.

## User-Facing Errors

- `ErrorArtwork` uses the supplied catwitch image at `/images/catwitch.webp` on unavailable-content and recovery screens. Keep the complete image and caption visible; do not crop it.
- Discover feed-loading failures use a text-only retry panel, without catwitch artwork.
- Discover renders no placeholder tiles or visible loading message while an empty feed request is pending, including Retry. Existing recipe cards stay mounted during background loads; a screen-reader status and `aria-busy` indicate loading.
- `AppErrorBoundary` and startup/configuration fallbacks show catwitch artwork and reload recovery instead of a blank application. The production service worker precaches the artwork and `offline.html` for unavailable navigations.
- `src/utils/userFacingErrors.ts` is the shared boundary for displaying backend, Cognito, storage, and network errors to users.
- Use `getUserFacingErrorMessage()` for UI messages and keep raw errors in `console.error` diagnostics only; do not render raw `error.message` or serialized error objects.

## Profile Route Resolution

- Workspace first paint comes from the current URL, never the previous tab in localStorage. Cached/resolved profiles remain mounted during background revalidation; uncached routes use `ProfileSkeleton`, and profile recipe skeletons appear only on the initial feed load.
- Profile routes track the requested sanitized username independently from the resolved profile record, so loading or failed `/u/:username` lookups cannot fall through to the signed-in user's profile.
- Failed profile lookups offer Retry profile and preserve matching cached content; only successful empty lookups say Profile not found.
- A profile route renders the private profile only when its requested username matches the signed-in user's username; unresolved routes render a loading or not-found state.

## Hosting And Image Fallbacks

- Amplify Hosting serves client-side routes through the SPA rewrite in `amplify.yml`; direct `/discover` and `/discover/` visits must resolve to `index.html`.
- Hosting selects Node.js 24 and installs once with `npm ci`; cache npm downloads (`.npm/`), not `node_modules`. The frontend reuses the backend phase's locked install.
- Profile and recipe cards use local/inline fallbacks for missing images and must not reference nonexistent `/api/placeholder/*` endpoints.

## Cognito Hosted-UI Domains

- The production `main-branch` stack owns the `arcanekitchen` Cognito domain prefix.
- Other Amplify branch stacks retain Amplify-managed unique domains; do not reuse the production prefix across branch deployments.
- Production OAuth callbacks include the generated `main.<app-id>.amplifyapp.com` origin when `AWS_APP_ID` is available, so Google sign-in can be tested before the custom-domain cutover.

## Recipe Save Counts

- Save counts ("hearts") are DERIVED from the `Favorite` records, not a stored counter: the count on a recipe is the number of `Favorite` rows whose `recipeId` matches it — i.e. how many people currently have it saved.
- To make this queryable, `Favorite` authorization includes `read` for authenticated users and guests (in addition to the owner write via `ownerDefinedIn('userId')`).
- `RecipeBuilder.tsx` requests indexed save statistics for displayed recipe IDs; only the viewer's stored favorite IDs are returned. Saved collections have their own user-index cursor. Membership toggles optimistically; counts change after backend success. Deletes use actual IDs, including legacy records.
- Favorites never import or write the old unscoped localStorage cache. Account changes clear private membership and discard stale responses.
- Guests use explicit `identityPool` auth for browse/statistics requests; members use `userPool`. Failed statistics offer Retry save counts and disable unknown membership writes rather than showing false zeroes.
- Card previews, the expanded view, and the Profile page (published + saved card counts) all read from `recipeSaves`; clicking the heart toggles the save (the heart was removed from the image overlay). The legacy `FeedRecipe.saves` string field (`'New'`) is NOT a count and must not be used for display.
- Saved hearts use a filled icon and `aria-pressed`, not a tinted selection background or border. Emporium hearts remain unboxed when selected or hovered.

## Routing (React Router)

- The community recipe page is named **Emporium** in headings, document titles, navigation, and user-facing copy. Its existing `/discover` URL and internal `Discover` view key remain compatible with shared links.

- Unknown routes show a dedicated recovery page; route-aware document titles distinguish Emporium, Build, Saved, Profile, and Backrooms. Admin matching is exact, not a prefix match.
- Shared recipe/profile paths accept trailing slashes and malformed URI escapes cannot crash route parsing. Query-string recipe IDs are decoded once.
- Returning to a profile URL without `?recipe=` dismisses the recipe overlay; renaming your profile replaces its route with the new handle.
- The account menu is removed. `ProfileLink` is an etched, illuminated portrait sigil that navigates directly to the viewer's own profile; hover/focus motion respects reduced motion. Log out is a discreet, muted text action at the bottom-right of the owner's profile, with nearby pending/error feedback. `WorkspaceFooter` exposes the X Feedback & Support link on every workspace.
- The Drafts page is retired; `/drafts` and `/drafts/` replace their route with `/build`, preserving query parameters and hashes. Saved is accessed from profile collections. Legacy `/saved` links redirect signed-in users to `/u/:username?collection=saved` while preserving recipe parameters; guests receive a sign-in invitation.
- All `AccessibleDialog` overlays dismiss on backdrop click by default, alongside keyboard containment, Escape dismissal, and focus restoration. Clicks within dialog content do not dismiss it; existing pending-save guards still apply.
- Discover distinguishes request failures (with Retry), empty collections, empty filters (with Clear all filters), and successful search counts. Search requires every query word to match recipe text, tags, or authors; it does not index ingredient records or internal owner IDs.
- Nonempty editor work autosaves without requiring a photo or ingredients; the latest owner-scoped unfinished recipe restores directly. Autosaves survive workspace navigation; synchronous pagehide/unmount checkpoints cover the debounce, with monotonic timestamps so same-tick IndexedDB writes cannot overwrite newer checkpoints.
- Authentication initialization waits for the live session check before showing the workspace, including when cached auth exists.
- Shared styles provide visible keyboard focus, higher-contrast muted text, and reduced-motion support.

- The SPA is wrapped in `BrowserRouter` (in `src/main.tsx`). `react-router-dom` is a dependency.
- The recipe "modal" opens in-place on top of the current page: opening a recipe calls `navigate('<current-pathname>?recipe=<id>')` so the base page stays in the URL (open-from-Discover, -Saved, -Profile all work; no more `stayInView` hack).
- Recipe attribution links (`by @username`) dismiss any open recipe overlay and activate an exact author filter in Discover from every recipe view; the selected author appears only in the dismissible Author Collection banner, which includes a `View author profile` action to `/u/:username`. Comment-author links also dismiss the recipe overlay before navigating to `/u/:username`.
- Author profiles are full pages only, never popups. Comment authors and mentions navigate directly to `/u/:username`.
- Usernames render without a leading `@` in profile/account identity and editor-preview displays; `@username` is reserved for clickable published recipe attribution and comment mentions.
- Recipe sharing copies the recipe URL directly to the clipboard and shows temporary `Copied!` feedback; it does not open a share menu or render a green status banner.
- `RecipeBuilder` derives view + modal from the URL via `useLocation`/`useNavigate`:
  - `recipeId = getRecipeIdFromPath(pathname + search)` → expanded recipe modal (`expandRecipe`), resolved from the feed or a direct `Recipe.get` for deep links.
  - `/u/:username` (`getProfileUsernameFromPath`) → Profile view.
  - `/discover` `/build` `/saved` → mapped by `viewForPath`; bare `/` redirects to `/discover`.
- Closing the recipe modal removes its `recipe` parameter while preserving the profile collection and Backrooms workspace selection (legacy `/recipe/:id` deep links fall back to Home on close).
- A `/u/:username` route matching the signed-in user's normalized username renders the editable private profile view, including published and saved recipes; other matching profiles render the read-only public view.
- Public profiles show published recipes only; the Saved tab is private and must not render for another user's profile.
- `UserProfileView`'s `RecipeCard` click must only fall back to `window.location.assign('/recipe/<id>')` when there is NO `onOpenRecipe` handler — never use `onOpenRecipe?.(id) ?? window.location.assign(...)`, because `onOpenRecipe` returns `undefined` (void) and `??` would then always hard-navigate to the legacy deep-link route, forcing a `Recipe.get` load instead of the in-place modal.
- The route-sync `useEffect` (`syncRecipeRoute`) must NOT re-open a recipe that was just dismissed: the effect depends on `expandedRecipeId`, so `collapseExpandedRecipe` sets `justClosedRecipeIdRef` to the id being closed and the effect skips re-expanding that id while the URL's `?recipe=` param is still pending a `navigate` flush. Without this guard, closing would reset `expandedRecipeId` → the effect re-runs → finds the recipe still in the URL → reopens the modal.
- Keep all URL writes on `navigate()`/`useNavigate()` — do NOT mix raw `history.pushState`/`replaceState` with the router.
- Discover and Build are not global navigation tabs. Create recipe lives in the upper-right banner action area on the Emporium and the owner's profile; the Emporium search uses the full row beneath it. The editor header owns the contextual Back to recipes action.
- The Discover search bar groups standard search, clear, and newest/oldest sort controls in one responsive surface; sorting is a labeled icon toggle rather than a separate select.
- Discover opens directly with search, Create recipe, filters, and the feed; there is no promotional welcome card above the search controls.
- The Emporium banner (`.ak-discover-intro`) must not shrink in its scrolling flex column. Keep `flex-shrink: 0` so long feeds cannot collapse the banner and clip search controls.
- Discover filters come only from tags on loaded community recipes. Multiple tags can be selected; recipes must match every selected tag, plus the search and author filters. Each tag toggles independently, Clear tags preserves search/author, and Clear all filters resets everything. There are no All/Favorites/New/My recipes shortcut chips or New card badges; “All” remains a valid community tag. Counts deduplicate each recipe's tags case-insensitively.
- Every page, loading/recovery surface, header, and footer uses the shared `ak-page-rail` width and responsive gutters in `src/styles/guild.css`: 1400px maximum, 1560px from 1700px screens, with 36px/24px/14px side padding. Page sections and profiles fill that rail without narrower nested caps. Profile identity stacks on narrow screens; forms/body copy remain left-aligned.

## Profile & Avatars

- User-facing copy calls the theme choice a “sign,” never “Birthsign.” Picker titles are “What's your sign?”, “Who's your familiar?”, and “Where's your sanctuary?” Profile modals have no Reset actions or horizontal action-row dividers. Internal `birthsignArtwork` and asset paths remain compatible.
- “Who are you?” combines username and portrait choices under one Save changes action. There is no standalone username-edit button. Cancel discards both drafts; username validation and the 30-day cooldown remain, with inline feedback. A locked username still permits portrait changes.
- “Who are you?” shows the portrait grid first, followed by the Name editor and format/cooldown guidance, with no tabs. One Save changes action applies both. Visible help/errors call the handle a name.

- The portrait dialog is titled “Who are you?” and expands to show its responsive preset grid without an internal scroll area. Character names reveal on hover/focus and remain visible on touch devices. Only the outer overlay scrolls on constrained screens.
- Familiar selection opens by clicking its image. Owner-only artwork controls show hover/focus hints and a gentle press response, respecting reduced motion. Cancel discards selection; Save waits for backend success and failures retain the selection for retry.
- The familiar section heading is “Familiar.” Portrait, Sanctuary, and Familiar hover states brighten the artwork without visible change-label overlays; accessible control names remain. Profile Share always copies the profile URL to the clipboard, showing Copying… then Copied! with a checkmark. Failures offer Try again; it never opens native sharing.
- There is no general Customize profile button. The Sanctuary banner opens its picker; sign/familiar artwork inside the chef-note disclosure opens their pickers. The portrait has a thin antique-brass rim with etched arcs, and clicking it opens “Who are you?” even while the note is collapsed. Quests remain non-editable Coming soon placeholders. Profile Pin recipe/Change pinned recipe controls appear only in the owner's admin-only Backrooms workspace; each focused dialog preserves unrelated choices.
- Sharing and Create recipe live in the profile banner. A note from the chef is collapsed by default and expands downward to reveal bio, sign, familiar, and compact quest rows. Owners activate the bio itself to edit; there is no separate Edit button.
- Saved recipes have no separate authenticated page; the profile's private Saved collection is URL-backed through `?collection=saved`, including refresh and back/forward navigation.

- Profile customization includes nine sign presets, six Sanctuary choices (The Library, The Cottage, The Inn, The Garden, The Observatory, The Manor), six named familiars, and one optional pinned published recipe. Main and side quests temporarily show Coming soon with no edit actions; stored quest data is preserved. Focused dialogs use “Save changes.” Sanctuary is stored in the legacy `calling` field with stable option IDs. Signs theme the full application palette. Tenet and pantry customization/display have been removed; legacy JSON is preserved for compatibility.
- Identity copy evokes an old culinary archive with restrained occult unease. Use original omens, vocations, and named companions (Salem is the black cat; Luna is the rabbit); avoid cute magic slogans and franchise-specific lore. See `docs/profile-sanctuaries.md` for the roster.
- The recipe editor groups essentials, ingredients, and method into spaced manuscript-style sections. Tags and notes/equipment use optional disclosures; the form includes photo selection/replacement. Prep time is entered in minutes and stored in the existing `HH:mm` duration format. Step fields have explicit accessible labels and resize vertically.
- `UserProfile.kitchenIdentity` is optional JSON, normalized through `src/utils/kitchenIdentity.ts` and persisted through `saveKitchenIdentityToBackend`. Customization waits for a successful owner-authenticated backend write before updating caches/UI; errors leave the editor open for retry. No Cognito attributes are added.
- Public profiles show published recipes only. Owners switch between Recipes and Saved in an equal-width tab row with centered labels, small counts, and an active underline. Admins get a third, plain-text Backrooms tab with no icon or artificial count. Saved has a screen-reader privacy description. Pinned recipes resolve only against that profile’s published collection; missing/deleted pins are hidden.
- Profile customization and avatar selection use `AccessibleDialog`; the customization form previews choices before save and Cancel discards them. Community save totals derive from published-recipe favorites, with no placeholder follower, level, or achievement counts.
- The 500-character About bio edits in place with identical reading/editing text metrics. A hidden text mirror sizes the editor immediately to the full bio without a height cap or internal scrolling; focus does not scroll the page.
- Deploy the updated Amplify data schema and regenerate outputs before using Kitchen Sanctuary persistence in a live environment.
- **The DynamoDB `UserProfile` model is the backend source of truth** for public profiles (`/u/:username` pages + recipe author attribution). One row per user: `userId` (owner), `username` (required, GSI key), `displayName` (required), `bio`, `avatar`, `needsUsernameSetup`. Auth is `ownerDefinedIn('userId')` for writes + authenticated/guest read, with `secondaryIndexes([index('username'), index('userId')])`. See `docs/data-models.md`.
- Recipe pages hydrate only their authors into `backendProfilesByUserId`/`backendProfilesByUsername`; `/u/:username` resolves through the username index. These backend maps win over localStorage. There is no production directory-wide profile scan.
- Username availability uses the existing username GSI, falling back to paginated scans for older/preview clients; failed checks reject saves. This check-then-write is not atomic. Renames update the existing row in place: secondary index keys are mutable.
- Name, portrait, and bio saves wait for successful backend writes before changing caches/UI. Name and portrait share one write; errors preserve drafts. `usernameUpdatedAt` persists the UI cooldown across login reconciliation.
- **Cognito is not the source of truth.** Cognito mirroring via `syncProfileToCognito` remains best-effort (`displayName`→`nickname`, `bio`→`custom:bio`, `avatar`→`custom:avatar`). Explicit profile saves require a successful owner-scoped `UserProfile` write; initialization synchronization remains best-effort.
- **The deployed Cognito pool schema is immutable.** Only attributes created when the pool was first deployed can be written (`nickname`, `custom:bio`, `custom:avatar`, character-preference customs). Adding new attributes to `amplify/auth/resource.ts` breaks the stack update — do not add any without recreating the pool (which deletes all users)
- `amplify/auth/resource.ts` declares the mutable attributes: `nickname`, `custom:bio`, `custom:avatar`, plus character-preference customs (`custom:cookingStyle`, `custom:magicalSpecialty`, `custom:favoriteIngredients`)
- The username/handle has no free Cognito attribute in the frozen schema, so it lives only in the `UserProfile` model + localStorage cache
- For offline/first-paint, profile data is cached in localStorage under `arcaneKitchen.userProfiles` (a record keyed by user id), seeded from Cognito attributes on sign-in; reads prefer `userAttributes` values; it is NOT the source of truth
- Avatars are preset fantasy portraits in `src/assets/avatars/`; the picker and random assignment use `DEFAULT_AVATAR_FILES`. Witch is retired from that roster; its asset remains for existing saved portraits. There is no custom photo upload.
- Optimized at build time via `vite-plugin-image-optimizer` (sharp, ~74% size reduction); all avatar `<img>` tags use `loading="lazy"`
- Selected avatar filename is saved to `custom:avatar` + `profileData.avatar` + the `UserProfile` row; displayed via `<img src={url} />`
- New profiles without an existing avatar are seeded with one random preset avatar from `src/assets/avatars/` and persist it until changed
- Fallback: if no avatar selected, shows the initial letter of the display name
- The external-profile block shows only `profileRouteProfile.avatar` (never the viewer's own avatar), and shares the profile handle via `shareProfile` → `onShareProfile`
- IndexedDB draft saves/deletes change only the target record and close their connections. Reads merge newer localStorage fallback records; autosaves serialize, retain one draft ID, and pause during publishing.

## CloudFront CDN

- `amplify/backend.ts` creates a CloudFront distribution (via CDK escape hatch) and exports its domain via `CfnOutput` + `backend.addOutput({ custom: { CloudFrontDomain } })`
- On bootstrap, `src/main.tsx` reads `outputs.custom.CloudFrontDomain` from `amplify_outputs.json` and stores it via `setCloudFrontDomain()` in `src/amplifyConfig.ts`
- `getRecipeImageSource` in `src/utils/recipeImages.ts` reads it dynamically at image-resolution time via `getCloudFrontDomain()`, falling back to `VITE_CLOUDFRONT_DOMAIN` env var. The feed and admin previews share this resolver; `RecipePhoto` resolves storage keys only for mounted admin thumbnails.
- No env var needed after `npx ampx sandbox deploy` — the domain is auto-detected from the outputs

## Sanctuary Design Language

- `docs/identity-art-prompts.md` is the editable artwork prompt book for all nine Birthsigns, six Sanctuaries, and six Familiars. Each entry is one self-contained generation paragraph. The constellation-only Birthsign prompts remain a reference; the supplied artwork includes illustrated figures around the stars. All six Sanctuaries and Familiars use light/dark artwork pairs selected by system color scheme.
- `ColorSchemeImage` renders both variants as overlapping layers and crossfades their opacity when the system color scheme changes. Use it for all paired light/dark imagery instead of an abrupt `<picture>` source swap; the global reduced-motion rule minimizes the transition when requested.
- Birthsign artwork lives in `src/assets/birthsigns/` as 1536×1024 WebP files, mapped to stable theme IDs by `src/theme/birthsignArtwork.ts`. The picker and saved artwork use uncropped 3:2 frames, independent of bio height. Saved artwork feathers only the outer 3% on each edge; the interior remains fully opaque, without an oval mask or rounded crop. Picker artwork stays unfaded. Artwork hover brightens the image rather than outlining the frame; keyboard focus remains visible.
- Birthsign order is The Wanderer, The Raven, The Wyrm, The Watcher, The Sage, The Fae, The Witch, The Sorcerer, The Mage. Legacy theme IDs remain stable for saved profiles. The Mage uses the former Witch mulberry palette, the Witch uses muted yellow-green, and the Sorcerer pairs crimson accents with pale blue reading surfaces and a crimson/deep-blue banner.

- `SanctuaryHeading` and `SanctuaryMotif` in `src/components/ui/` share the profile atmosphere presets across Build and Backrooms. Build uses the signed-in viewer's Sanctuary artwork instead of the generic motif and shows only New recipe/Edit recipe plus its contextual back action.
- Profile, Discover, and Build banners use responsive Sanctuary artwork. Profiles do not repeat the Sanctuary icon or name beside the identity; the banner image is the public indicator. Discover and Build use the signed-in viewer's Sanctuary.
- Profile banners show the username as a single truncated line over the artwork; do not repeat it in the profile body or add a generic Sanctuary heading, Birthsign name, symbol, or lore line. The former username area presents the bio as an About section. Discover has no eyebrow label above Emporium, and shared empty states have no decorative pseudo-icon.
- Banner titles use the `Almendra` display face with Fraunces/serif fallbacks; body copy and form controls retain the existing typography.
- Page headers, recipe placeholders, and accent/focus colors inherit the signed-in viewer’s saved `kitchenIdentity.theme` through `src/theme/sanctuaryTheme.ts`; guests use Moonlit. Visiting another cook keeps the viewer’s app theme while that cook’s profile banner retains its own atmosphere.
- The login modal uses the original `/images/member-kitchen-hero.webp` as an edge-to-edge 3:2 tabletop for its initial choice screen. Compact email/recovery views grow only to fit their content, capped by the visible viewport; secondary email actions share a row. There is no wood-extension asset, added image band, or white/stacked fallback; scrolling is reserved for constrained screens.
- Initial and desktop artwork uses `object-fit: contain` in a matching 3:2 frame. Compact expanded forms use a centered `cover` fit so the original image fills the content-sized frame without stretching or margins; some outer scenery is cropped in that mode.
- Sign-in opens with one non-selectable, stylized `Arcane Kitchen` heading, native Google SSO and a visible `Continue with email` disclosure; there is no OR divider. Choosing email hides social sign-in and focuses the email field. Credentials stay mounted when switching options, and errors/recovery retain email mode unless the user explicitly goes back. The X is anchored to the image’s top-right; do not restore extra welcome copy.
- All authentication headings are non-selectable. Submit, password recovery, and back-navigation buttons share the glass treatment, including Amplify's native link-style buttons.
- Auth glass-button rules exclude `.amplify-alert__dismiss`; error alerts reserve a compact dismiss column so messages wrap normally instead of being squeezed by a full-width close button.
- `AuthModal` owns the viewport-bounded image/form layout and visual-viewport keyboard resizing. Keep its close control outside the scrollable form area; Amplify container widths must be fluid and its default form padding removed inside `.auth-panel` to avoid clipping. Native form keyboard behavior is preserved, and the install prompt is hidden while authentication is open.
- Discover remains search-first with no promotional hero. Recipe cards and expanded recipes use parchment surfaces, clear serif headings, restrained jewel accents, and keyboard-activatable recipe titles.
- Shared `ak-panel`, `ak-recipe-card`, `ak-eyebrow`, `ak-banner-action`, and `ak-empty-state` classes live in `src/index.css`. Button/Input/Card/Badge use these theme tokens instead of separate dark/neon styling.
- Glass controls share `--ak-glass-*` tokens and explicit `ak-button-*` variants. `ui/Button` forwards native refs, defaults to `type="button"`, and provides loading, choice, image, menu, banner, overlay, and quiet variants. Native framework controls keep scoped adapters; never apply glass styling to every raw button or alert-dismiss control.
- `RecipeTagFilters` shows six community tags plus every selected overflow tag, with Show all and Clear tags actions. Phones use one horizontally scrolling collapsed row and wrap expanded tags without clipping. Primary navigation/logo buttons remain visually transparent and spring on press (except reduced motion); the sort toggle has fixed narrow/wide widths so Newest/Oldest cannot shift layout.
- Shared controls have a smaller press bounce than the logo and respect reduced motion. Headings and static login-modal text are non-selectable; login inputs retain native text selection/editing.
- Build uses one native page scroll area at every width. Its persistent Publish/Discard bar sits outside the scroll area so it cannot cover fields. Keep the `ak-workspace-build` and `ak-editor-fields` hooks.
- The editor preview has no generic heading, eyebrow, or subtitle—only the recipe itself. From 1280px it sits beside the form; narrower layouts place it after the form.
- `WorkspaceScroll` makes every workspace's full width, including both outside gutters, natively scrollable. No wheel forwarding or independent editor/preview scroll boxes are used; fields, horizontal gestures, zoom, and dialogs retain native behavior.
- Catwitch remains the complete, uncropped recovery artwork. Shared auth inputs associate labels and errors with their fields; pale-on-parchment error colors must not be reintroduced.

## Merlin Color Palette

- `src/theme/merlinPalette.ts` is the centralized Merlin/wizard accent palette (`MERLIN_PALETTE`) plus `randomMerlinColor()`.
- Add/remove hex entries there; every consumer updates automatically.
- Each Discover tag selection receives its own random palette color, retained while other tags toggle and applied through inline `style`. All palette colors read well with white text.
- Recipe tags in the Build editor/preview and expanded recipe modal receive stable random colors from the same palette when they load; dynamic colors use inline `style` values.
- Profile collection underlines use a cool-to-warm left-to-right progression from the same palette: Recipes, then Saved.
- `StartupLoading` presents a parchment startup scene with an Almendra title and lightweight inline pot illustration. Steam, embers, and activity dots use CSS motion with reduced-motion support; one Merlin accent is chosen per display. The live startup status remains until auth resolves, without artificial delay or progress percentages. After 12 seconds it offers a reload action with an honest long-wait message; the timer is cleared on unmount.
- The sign-in button (`Button` primary variant in `src/components/ui/Button.tsx`) uses amethyst/indigo tones from the palette.
- Active and selected controls use `randomMerlinColor()` from `src/theme/merlinPalette.ts`; do not add hard-coded orange or brown button states.

## Service Worker (PWA)

- The SW (`public/sw.js`) is registered **only in production** (`import.meta.env.PROD` in `src/main.tsx`). Dev unregisters only this app's `/sw.js` worker and removes only `arcane-kitchen-*` caches. Production cleanup uses the same cache prefix; arbitrary API GETs are not cached and asset writes use `waitUntil`.
- Why: `sw.js` serves same-origin static GETs cache-first, except runtime `amplify_outputs.json`, which is always fetched from the network. Caching Vite dev modules (`/node_modules/.vite/deps/*`) across optimize passes yields duplicate module instances in the browser ("Invalid hook call: dispatcher is null"). Hashed prod bundles are immutable and safe.
- `amplify_outputs.json` is never cached because stale branch Identity Pool IDs cause authentication and data requests to fail after an Amplify environment is replaced.
- Caches left behind by an unregistered dev SW can hold stale/mangled copies of unhashed source modules (e.g. the old pre-router `RecipeBuilder.tsx`), so dev boot also runs `caches.delete()` on every recognized cache name.
- If the dev console still shows the duplicate-React error after a code fix, unregister the SW + clear site data once (DevTools → Application → Service Workers).

## Backrooms (Admin)

- **Backrooms** is the admin's private profile workspace at `/u/:username?workspace=backrooms`. It is rendered only for the signed-in admin's own profile; another cook's profile never mounts admin tools. Legacy `/admin` links replace their route with this workspace for admins, preserving query parameters and hashes; other visitors receive the access-required screen.

- `AdminDashboard` renders embedded in the profile, using the same shared banner dimensions and outer header/footer as other profile collections. Collection selectors sit inside the tool header. The Your profile sidebar action owns profile pin selection; the separate featured-recipe card controls the community spotlight. Recipe rows, ownership transfer, user/comment moderation, search, paging, and guarded mutations remain available. Admin recipe/conversation links open in place over Backrooms; successful mutations refresh the parent feed, featured selection, profiles, and detail caches. `src/styles/admin.css` owns these layouts.

- Extracted `RecipesPanel` and `CommentsPanel` require the shell's `recipeHref` for their links. `RecipesPanel` also consumes feature state and `onFeature`; its Feature action is disabled while unavailable, loading, busy, hidden, or already selected. `AdminRecipe.imageUrl` is optional/nullable for featured thumbnails.

- The sidebar feature uses the `FeaturedRecipe` model's fixed `emporium` record (`recipeId`, nullable when cleared). Only the Cognito `Admins` group can write; members and guests can read. Admins choose Feature on a visible recipe or Clear featured recipe in their Backrooms workspace. Writes use existing pending-action guards and update the UI after backend success. The public card resolves independently of feed pagination and hides for an empty, hidden, missing, or unavailable selection. Deploy the updated data schema and regenerate Amplify outputs before using this feature live.

- Admin collections provide search, visibility/account-state filters, ten-row result pages, status badges, and links to recipes/conversations. Recipe/comment loading follows backend pagination; refresh failures retain existing records and distinguish unavailable collections from empty results.
- Existing destructive actions use a keyboard-accessible confirmation dialog. All admin writes are deduplicated while pending, check GraphQL errors before changing UI state, and show success/error feedback. Refresh and mutation controls are disabled during conflicting operations.
- The console uses a labeled mobile/icon desktop rail (tooltips, 44px targets, active panel title repeated in the header), recipe ownership transfer, a horizontally scrollable users table, comment moderation, cursor-paged activity, and a Reports placeholder (no report model). Active controls use a stable `randomMerlinColor()`.
- Transfer destinations exclude the recipe's current owner and any banned or deleted account. The shell merges `UserProfile` moderation flags (`isBanned`/`isDeleted`/`contentHidden`) onto `listAdminUsers` rows for status display and filtering; backend read authorization is unchanged.
- Deleting a user requires typing the account email, shows the owned-recipe count, and offers a recommended (not forced) reassign-first path that opens Recipes with the account's username as its search query. `FORCE_CHANGE_PASSWORD`/`RESET_REQUIRED` accounts show a "Password change pending" badge.
- Planning and progress are tracked in `docs/admin-dashboard.md`.
- `docs/screenshots/admin-dashboard/README.md` documents PR #115's desktop/mobile captures, fictional preview fixtures, interaction checks, and unresolved findings at the captured commit.
- Admin membership uses the Cognito `Admins` group; the first administrator is assigned manually through Cognito/AWS administration.
- Recipe and comment admin mutations are authorized by the `Admins` group in `amplify/data/resource.ts`; frontend checks must not be treated as authorization.
- Backrooms reads the live Cognito session group claim; group membership is not persisted in localStorage. Primary routes are Emporium `/discover`, Build `/build`, and the owner's profile with its private workspace query parameter.
- `WorkspaceHeader` uses `ProfileLink` for direct profile navigation. There is no dropdown or separate Backrooms navigation item in the header.
- User deletion, banning, content hiding, restoration, audit logging, and ownership transfers use the admin-only `adminActions` backend mutation; public feed filtering and a fully atomic multi-record ownership transaction remain follow-up work.
- `Recipe` and `Comment` include moderation visibility metadata; `UserProfile` stores moderation state and `AdminAuditLog` stores admin-action history. Privileged operations and feed filtering must still be backend-enforced before these fields are used in production flows.
- The admin Users tab reads all Cognito users through the admin-authorized `listAdminUsers` query; `UserProfile` remains the source for app profile and moderation metadata.
- The `Admins` Cognito group uses a separate identity-pool role, so admin recipe-image uploads require an explicit `Admins` storage rule in addition to the authenticated rule.
- Moderation metadata is writable only by admins (plus the privileged backend resource), not record owners. Admin Cognito policies are scoped to the application's pool; handlers use SDK v3 on Node.js 22. Moderation follows every page with bounded write concurrency; transfers validate destination status, use conditional writes, and report failed compensation honestly.
- New photo uploads use `recipe-uploads/{identityId}/…`; ordinary members can write/delete only their own identity prefix. Existing `recipe-images/*` keys remain publicly readable but admin-write-only. Keep these roots disjoint: Amplify rejects a broad rule that is a prefix of an `{entity_id}` rule.

## Agent checklist for every PR

- `.github/workflows/pr-checks.yml` runs independent Lint, Unit tests, CLI tests, Build, Backend types, Backend synthesis, Production dependency audit, and Browser journeys/accessibility checks. CI uses Node.js 24, `npm ci`, an npm download cache, read-only access, and per-PR cancellation; no AWS credentials or outputs are needed. Browser artifacts are retained for 14 days.
- `npm run check:backend:synth` synthesizes the actual backend with a fabricated account/context and temporary outputs. Its child process strips AWS/deployment environment variables, uses empty AWS config/credential files, and disables metadata credentials. It validates storage rules, bundling, and stack wiring without deploying or reading AWS; TypeScript/schema-shape tests alone cannot catch those errors.
- Vitest runs frontend tests plus `amplify/**/*.test.ts` (backend tests use the Node environment and mocked services). `npm run check:backend` checks backend types without deployment. Run the Node CLI tests separately.
- Validate dependency updates with a clean `npm ci` using CI's Node/npm versions, not only an existing `node_modules`. Amplify bundles nested dependencies; incomplete OpenTelemetry/CDK lock entries can pass local tests but fail every CI job during installation.
- Vite 7 requires Node.js 20.19+ or 22.12+; Node.js 24 is recommended. Sign-in forms and Backrooms are lazy-loaded. `aws-sdk` v2 remains dev-only for the migration CLI; deployed handlers use v3. The Handlebars override patches Amplify's pinned generator dependency.
- `docs/repository-review.md` records fixed findings, measured bundle changes, deployment requirements, and outstanding backend-enforcement/toolchain risks. A clean production audit does not imply a clean development-toolchain audit.

1. Check whether any change made AGNET.md inaccurate.
2. If yes, update AGNET.md before opening or merging the PR.
3. Keep updates short, factual, and specific.
4. Update related docs (`README.md`, `docs/*`) when needed.

## GitHub Notifications

- The Elevator Robot Mattermost channel `#arcane-kitchen` mirrors Brain in Cup's detailed PR lifecycle, discussion, review, inline-comment, and `main` push notifications.
- `.github/workflows/mattermost-notifications.yml` runs trusted code from `main` with the channel-locked `ARCANE_KITCHEN_MATTERMOST_WEBHOOK_URL` repository secret. Never check out PR head code in its secret-bearing job.
- `.github/workflows/mattermost-review-events.yml` relays review event IDs without secrets; the receiver validates them and fetches GitHub details. It also runs notification tests when the workflows or notifier change.
- Run `python3 -m unittest discover -s scripts/notifications -p 'test_*.py' -v`. Coverage, live verification, and maintenance are documented in `docs/github-notifications.md`.

## AWS Account Migration Tool

- `scripts/migrate-aws-account.cjs` migrates production Cognito identities, application records, and recipe images from the Brain account to the dedicated Arcane.Kitchen account; configuration is in `scripts/aws-account-migration.config.cjs`.
- Migration artifacts belong under ignored `.migration/`; they contain user data and must never be committed.
- The migration SDK/config initialization is deferred until AWS services are requested. Pure helpers import without local AWS files; the CLI suite verifies this in a fresh process with missing config/credential paths.
- AWS-mutating commands are dry-run-only unless given the exact `--apply --confirm-account 617394174030` guard.
- The final source export must be created after writes are frozen with `--confirm-source-frozen`; rehearsal exports cannot be applied.
- Three native-plus-Google duplicate pairs merge into 11 destination users. Profile conflicts and administrator grants require explicit approval in `identity-review.json`; four duplicate favorites are intentionally collapsed.
- Run `node --test scripts/migrate-aws-account.test.cjs` in addition to the existing Node CLI test. See `docs/aws-account-migration-runbook.md` for the ordered workflow.

## Writing style

- Prefer simple bullets over long paragraphs.
- Remove outdated statements instead of stacking contradictions.
- If something is not final, mark it clearly as temporary.
