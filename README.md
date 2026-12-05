# Arcane Kitchen

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL%20v3-blue.svg)](LICENSE)

Arcane Kitchen is a community recipe app.

People can discover recipes from other cooks, save favorites, and publish their own recipe posts with photos.

## What the app does now

- Discover recipes in a shared feed
- Search and filter recipes by tags
- Expand recipe cards to view ingredients and instructions
- Favorite/unfavorite recipes
- Create and publish new recipes (logged-in users)
- Upload recipe images
- Delete your own recipes

## Tech stack

- React + TypeScript + Vite
- AWS Amplify Gen 2
  - Auth (Cognito)
  - Data (AppSync + DynamoDB)
  - Storage (S3)

## Data models

- `Recipe`
- `Ingredient`
- `RecipeIngredient`
- `Favorite`

Backend schema lives in `amplify/data/resource.ts`.

Simple model overview: [`docs/data-models.md`](docs/data-models.md)

## Local development

For a backend-free UI preview, set `VITE_MOCK_PREVIEW=true` in `.env.local`, then run `npm ci` and `npm run dev`. The preview strip switches between a guest, the fictional Rowan account, and an admin preview. Demo recipes, saves, comments, uploads, profile changes, and featured-recipe selection persist across reloads in the current tab (`arcaneKitchen.previewData.v1` sessionStorage). Production builds exclude this mode and its fixtures. Remove the flag to use a real backend.

The UI and cooking companion are documented in [UI design](docs/ui-design.md).
The [public-release review](docs/public-release-review.md) covers pagination,
browser verification, and mandatory deployment/launch gates.

Prerequisites:

- Node.js 24 recommended (Vite requires 20.19+ or 22.12+)
- AWS credentials with Amplify deployment access, only when working with a real backend

Install dependencies:

```bash
npm install
```

Deploy a sandbox backend and generate outputs:

```bash
npm run deploy:sandbox
```

Start the frontend:

```bash
npm run dev
```

Optional: delete your sandbox when done:

```bash
npm run destroy:sandbox
```

## Deployment

- Production deploys run through Amplify Hosting using `amplify.yml`.
- `amplify_outputs.json` is generated during deploy and used by the frontend at runtime.
- Hosting uses Node.js 24 and one locked `npm ci` install; only npm downloads are cached.
- Ingredient-storage, authorization, and cursor-query changes require a coordinated backend/frontend deployment. Verify legacy chronology/index-key coverage before promoting pagination; old frontend tabs must reload. See [review and rollout notes](docs/public-release-review.md).
- New owner-scoped photo uploads use `recipe-uploads/`; existing `recipe-images/` keys remain readable. The disjoint roots satisfy Amplify's storage access-path validation.

## Verification

```bash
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
```

The review's fixed findings, performance measurements, and remaining risks are in
[`docs/repository-review.md`](docs/repository-review.md).
The backend synthesis check uses dummy context and no AWS credentials; it does not deploy.

## Contributing

See `CONTRIBUTING.md`.

## License

GNU Affero General Public License v3.0 (AGPL-3.0). See [LICENSE](LICENSE).
