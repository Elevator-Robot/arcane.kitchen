# Data Models

This document gives a simple overview of the app's current backend models.

Source of truth: `amplify/data/resource.ts`.

## Cursor collection query

- `browseCollection` is a read-only Lambda-backed AWSJSON query. Public recipe
  pages and targeted statistics accept guest IAM or member user-pool auth;
  private collections derive the owner from session claims, and admin reads
  require the live `Admins` group.
- `amplify/paginationIndexes.ts` adds chronology/owner/favorite/parent GSIs to the
  existing Amplify custom tables while preserving schema indexes.
- `RecipeIngredient.recipeIngredientsByRecipe` supports indexed legacy details.
- Collection pages are capped at 24 items/four evaluated source pages. Empty
  pages may continue; counts cannot silently be partial. Full authorization,
  consistency, key-coverage prerequisites, and deployment limits are in
  [the release review](public-release-review.md).
- Native model authorization is unchanged. This query is not a replacement for
  comprehensive backend visibility and ban enforcement.

## `Recipe`

Purpose: stores recipe posts shown in the shared feed.

Main fields:

- `id`
- `name` (required)
- `ownerId` (required)
- `createdBy` (required; synchronized to the owner's `UserProfile.username`, stored as `@username`)
- `description`
- `instructions` (array of strings)
- `ingredients` (optional JSON array of `{ name, amount, unit }`; new writes save this atomically with the recipe)
- `prepTime`
- `tags` (array of strings)
- `imageUrl`
- `recipeNameKey`
- `recipeFingerprint`
- `ratings` (array of JSON values)
- `isHidden`
- `hiddenAt`
- `hiddenBy`

Auth:

- Owner can create/update/delete/read
- Members of the Cognito `Admins` group can create/update/delete/read
- Authenticated users can read
- Guests can read
- Only admins/privileged backend resources can write moderation metadata; owners cannot unhide moderated records.

## `FeaturedRecipe`

Purpose: stores the administrator-selected recipe shown in the Emporium sidebar.

- The application uses the fixed record ID `emporium`.
- `recipeId` references a recipe; `null` clears the selection.
- Only members of the Cognito `Admins` group can create, update, or delete records.
- Authenticated users and guests can read.
- The public card directly resolves the selected recipe, independently of the loaded
  feed. Missing, hidden, and cleared selections render no card.
- Admin writes re-check recipe availability and wait for a successful backend
  response before updating the selection in the UI.
- Deploy the data schema and regenerate Amplify outputs to enable live persistence.

## `Ingredient`

Purpose: stores legacy ingredient names. New recipe writes use `Recipe.ingredients`.

Main fields:

- `id`
- `name` (required)

Auth:

- Admins can create/update/delete/read; ordinary authenticated users can read
- Guests can read

## `RecipeIngredient`

Purpose: links legacy recipes to ingredients and stores quantity details. The app
reads these paginated joins only when `Recipe.ingredients` is null; editing a legacy
recipe writes the inline field without deleting historical joins.

Main fields:

- `id`
- `recipeId` (required)
- `ingredientId` (required)
- `quantity` (required JSON; amount/unit payload)

Auth:

- Admins can create/update/delete/read; ordinary authenticated users can read
- Guests can read

## `Favorite`

Purpose: stores which recipes a user has favorited.

Main fields:

- `id`
- `userId` (required)
- `recipeId` (required)

Auth:

- Owner writes based on `userId`; admins can manage records
- Authenticated users and guests can read (including public save totals); only the UI collection is private

## `Comment`

Purpose: stores comments attached to recipes.

Main fields:

- `id`
- `recipeId` (required)
- `userId` (required)
- `author` (required)
- `content` (required)
- `parentId`
- `isHidden`
- `hiddenAt`
- `hiddenBy`

Auth:

- Owner can create/update/delete/read
- Members of the Cognito `Admins` group can create/update/delete/read
- Authenticated users can read

## Relationships at a glance

- A recipe can have many linked ingredients through `RecipeIngredient`.
- An ingredient can be reused across many recipes through `RecipeIngredient`.
- A user can have many favorite recipes through `Favorite`.
- `Recipe.ownerId` identifies the owner; `Recipe.createdBy` is denormalized display metadata and must match that owner's username.

## `UserProfile`

Purpose: stores the public profile and moderation state for a user. Public
profiles power `/u/:username` pages and recipe author attribution.

Main fields:

- `id` (auto-generated)
- `userId` (required, owner)
- `username` (required; mutable GSI key — renames update the existing row)
- `displayName` (required)
- `bio`
- `avatar` (preset filename)
- `kitchenIdentity` (optional JSON): `theme`, `calling`, `familiar`, `motto`, `quest`, `sideQuest`, `pantry`, `signatureRecipeId`. The persisted `theme` and `calling` keys are presented as sign and Sanctuary; legacy option IDs remain stable. `motto` and `pantry` are retained for compatibility but have no editor/display. Defaults and limits live in `src/utils/kitchenIdentity.ts`; presets are creative choices, not achievements.
- `needsUsernameSetup`
- `usernameUpdatedAt` (persists the UI's name-change cooldown)
- `isBanned`
- `isDeleted`
- `contentHidden`
- `moderationUpdatedAt`
- `moderationUpdatedBy`

Indexes:

- `secondaryIndexes([index('username'), index('userId')])`

Username uniqueness is enforced server-side by
`isUsernameTakenServerSide` (backend GSI query, with a paginated scan fallback)
on create/rename; failed checks reject the save. A small race window remains
because checking availability and writing the profile are separate operations.

On login, the backend profile is reconciled first. Cognito attributes are used
only to seed a missing `UserProfile` row and do not overwrite an existing row.

Kitchen Sanctuary customization uses the existing owner-write/public-read authorization.
The save path updates only `kitchenIdentity` on an existing profile and surfaces failed
mutations instead of caching an unsaved choice. Other profile edits preserve this field.
No new Cognito attributes are needed. Deploy the data schema and regenerate Amplify
outputs before validating live saves across accounts. A signature recipe is displayed
only if it belongs to the profile's currently published recipe collection.

Auth:

- Owners can create/update their profile through `ownerDefinedIn('userId')`
- Authenticated users and guests can read public profiles
- Members of the Cognito `Admins` group can access moderation operations
- Owners cannot write moderation flags or moderator attribution fields

## `AdminAuditLog`

Purpose: records admin moderation and ownership actions.

Main fields:

- `actorUserId` (required)
- `action` (required)
- `targetType` (required)
- `targetId` (required)
- `before`
- `after`
- `createdAt` (required)

Auth:

- Members of the Cognito `Admins` group can read audit records

## Admin authorization

- The Cognito `Admins` group has backend-authorized mutation access to
  `Recipe` and `Comment` records, including records the admin does not own.
- The admin Lambda performs privileged moderation and audit writes; ordinary
  owners cannot change moderation metadata.
- Complete server-enforced hidden-content and ban filtering remains follow-up
  work. Client-side filtering, including shared links, is not an authorization
  boundary. See `docs/repository-review.md`.
