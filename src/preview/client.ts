import { previewDishes } from './fixtures';
import type { BrowseRequest } from '../utils/browseCollection';

type Row = Record<string, any>;

const profiles = ['rowan', 'sage', 'marlow'].map((username, i) => ({
  id: `preview-profile-${i}`,
  userId: `preview-cook-${i}`,
  username,
  displayName: username,
  bio: [
    'A flour-dusted notebook, a pot on the stove, and a cat who thinks he owns the kitchen. Collecting recipes for quiet evenings and crowded tables.',
    'Following the seasons, growing more herbs than I need, and finding a use for every last lemon.',
    'Early mornings at the oven. Late nights at the table. There is always enough for one more.',
  ][i],
  avatar: ['wanderer.webp', 'juniper.webp', 'innkeeper.webp'][i],
  kitchenIdentity: JSON.stringify({
    theme: ['moonlit', 'grove', 'sunroom'][i],
    calling: ['hearthkeeper', 'dough-artificer', 'herb-druid'][i],
    familiar: ['cat', 'fox', 'owl'][i],
    signatureRecipeId: `preview-recipe-${i}`,
  }),
  needsUsernameSetup: false,
  createdAt: '2026-08-14T12:00:00Z',
  updatedAt: '2026-10-20T12:00:00Z',
}));

const recipes = previewDishes.map(
  (
    { name, description, tags, prepTime, imageUrl, instructions, utensils },
    i
  ) => ({
    name,
    description,
    tags,
    prepTime,
    imageUrl,
    instructions,
    utensils,
    id: `preview-recipe-${i}`,
    ownerId: profiles[i % profiles.length].userId,
    createdBy: `@${profiles[i % profiles.length].username}`,
    notes:
      'Make it your own: taste as you go, use what is in season, and leave a note about your favorite variation.',
    createdAt: new Date(Date.UTC(2026, 9, 20 - i)).toISOString(),
    ratings: [],
    isHidden: false,
  })
);

const tables: Record<string, Row[]> = {
  AdminAuditLog: [
    {
      id: 'preview-audit-0',
      actorUserId: 'preview-cook-0',
      action: 'transferOwnership',
      targetType: 'Recipe',
      targetId: 'preview-recipe-0',
      createdAt: '2026-10-22T12:00:00Z',
    },
  ],
  FeaturedRecipe: [{ id: 'emporium', recipeId: 'preview-recipe-2' }],
  Recipe: recipes,
  UserProfile: profiles,
  Ingredient: previewDishes.flatMap((dish, i) =>
    dish.ingredients.map(([name], j) => ({ id: `ingredient-${i}-${j}`, name }))
  ),
  RecipeIngredient: previewDishes.flatMap((dish, i) =>
    dish.ingredients.map(([, amount, unit], j) => ({
      id: `link-${i}-${j}`,
      recipeId: recipes[i].id,
      ingredientId: `ingredient-${i}-${j}`,
      quantity: JSON.stringify({ amount, unit }),
    }))
  ),
  Favorite: recipes.flatMap((recipe, i) =>
    Array.from({ length: [24, 18, 31, 12, 9, 16, 21][i] }, (_, j) => ({
      id: `favorite-${i}-${j}`,
      recipeId: recipe.id,
      userId: j === 0 && i % 2 ? profiles[0].userId : `sample-reader-${j}`,
    }))
  ),
  Comment: [
    {
      id: 'preview-comment',
      recipeId: recipes[0].id,
      userId: profiles[1].userId,
      author: '@sage',
      content:
        'Made this with chestnut mushrooms and a little thyme from the garden. The pasta water makes all the difference!',
      createdAt: '2026-10-21T12:00:00Z',
    },
  ],
};
const previewSeedUser = { ...profiles[0] };

function matches(row: Row, filter?: Row): boolean {
  return (
    !filter ||
    Object.entries(filter).every(([key, condition]) => {
      if (key === 'and')
        return condition.every((part: Row) => matches(row, part));
      if (key === 'or')
        return condition.some((part: Row) => matches(row, part));
      if ('eq' in condition) return row[key] === condition.eq;
      if ('ne' in condition) return row[key] !== condition.ne;
      throw new Error(`Unsupported preview filter: ${key}`);
    })
  );
}

// Preview records survive reloads in this tab; production never imports this store.
const PREVIEW_STORE_KEY = 'arcaneKitchen.previewData.v1';
try {
  const saved = JSON.parse(sessionStorage.getItem(PREVIEW_STORE_KEY) || 'null');
  if (saved && typeof saved === 'object') {
    for (const [name, rows] of Object.entries(tables)) {
      const records = saved[name];
      if (
        Array.isArray(records) &&
        records.every((row) => row && typeof row.id === 'string')
      ) {
        rows.splice(0, rows.length, ...records);
      }
    }
  }
} catch {
  /* A fresh fixture set is used when tab storage is unavailable. */
}

const persistPreviewData = () => {
  try {
    sessionStorage.setItem(PREVIEW_STORE_KEY, JSON.stringify(tables));
  } catch {
    /* The preview remains usable in memory. */
  }
};

const scenarios = new Map<string, 'error' | 'empty' | 'hold'>();
const SCENARIOS_KEY = 'arcaneKitchen.previewScenarios.v1';
try {
  const saved = JSON.parse(sessionStorage.getItem(SCENARIOS_KEY) || '[]');
  if (Array.isArray(saved))
    for (const [collection, mode] of saved)
      if (
        typeof collection === 'string' &&
        ['error', 'empty', 'hold'].includes(mode)
      )
        scenarios.set(collection, mode);
} catch {
  /* Recovery fixtures remain usable without tab storage. */
}
const heldRequests = new Map<string, (() => void)[]>();
/** Development-only recovery fixtures; never imported by a production build. */
export function setPreviewScenario(
  collection: string,
  mode?: 'error' | 'empty' | 'hold'
) {
  if (mode) scenarios.set(collection, mode);
  else scenarios.delete(collection);
  try {
    sessionStorage.setItem(SCENARIOS_KEY, JSON.stringify([...scenarios]));
  } catch {
    /* In-memory fixture changes still work. */
  }
  if (mode !== 'hold') {
    heldRequests.get(collection)?.forEach((resolve) => resolve());
    heldRequests.delete(collection);
  }
}

export const mockClient = {
  queries: {
    async browseCollection({ request: raw }: { request: string }) {
      const request = JSON.parse(raw) as BrowseRequest;
      if (scenarios.get(request.collection) === 'hold')
        await new Promise<void>((resolve) =>
          heldRequests.set(request.collection, [
            ...(heldRequests.get(request.collection) || []),
            resolve,
          ])
        );
      if (scenarios.get(request.collection) === 'error')
        return {
          data: null,
          errors: [{ message: 'Private preview backend diagnostic.' }],
        };
      if (scenarios.get(request.collection) === 'empty')
        return { data: { items: [], nextToken: null } };
      const role = sessionStorage.getItem('arcaneKitchen.previewRole');
      const ownerId = 'preview-cook-0';
      if (request.collection.startsWith('admin') && role !== 'admin')
        return {
          data: null,
          errors: [{ message: 'Administrator access is required.' }],
        };
      if (
        ['ownedRecipes', 'saved', 'comments', 'replies'].includes(
          request.collection
        ) &&
        role !== 'admin' &&
        role !== 'member'
      )
        return {
          data: null,
          errors: [{ message: 'Sign in to view this collection.' }],
        };
      const profileRows = tables.UserProfile;
      if (request.collection === 'adminOwnedCount')
        return {
          data: {
            items: [
              {
                id: request.ownerId,
                count: tables.Recipe.filter(
                  (row) => row.ownerId === request.ownerId
                ).length,
              },
            ],
            nextToken: null,
          },
        };
      if (request.collection === 'profiles')
        return {
          data: {
            items: profileRows.filter((row) =>
              request.recipeIds?.includes(row.userId)
            ),
            nextToken: null,
          },
        };
      if (request.collection === 'stats')
        return {
          data: {
            items: (request.recipeIds || []).map((id) => ({
              id,
              count: tables.Favorite.filter((row) => row.recipeId === id)
                .length,
              ownIds:
                role === 'guest' || !role
                  ? []
                  : tables.Favorite.filter(
                      (row) => row.recipeId === id && row.userId === ownerId
                    ).map((row) => row.id),
            })),
            nextToken: null,
          },
        };
      let rows: Row[] =
        request.collection === 'adminUsers'
          ? profileRows.map((profile) => ({
              ...profile,
              id: profile.userId,
              status: 'CONFIRMED',
              enabled: !profile.isBanned && !profile.isDeleted,
              email: `${profile.username}@example.test`,
            }))
          : request.collection === 'adminAudit'
            ? tables.AdminAuditLog
            : ['comments', 'replies', 'adminComments'].includes(
                  request.collection
                )
              ? tables.Comment
              : request.collection === 'saved'
                ? tables.Favorite.filter(
                    (row) => row.userId === ownerId
                  ).flatMap((favorite) =>
                    tables.Recipe.filter((row) => row.id === favorite.recipeId)
                  )
                : tables.Recipe;
      if (!request.collection.startsWith('admin'))
        rows = rows.filter((row) => !row.isHidden);
      if (request.collection === 'ownedRecipes')
        rows = tables.Recipe.filter((row) => row.ownerId === ownerId);
      if (request.ownerId)
        rows = rows.filter((row) => row.ownerId === request.ownerId);
      if (request.author)
        rows = rows.filter(
          (row) =>
            String(row.createdBy || '')
              .replace(/^@/, '')
              .toLowerCase() === request.author!.toLowerCase()
        );
      if (request.collection === 'comments')
        rows = rows.filter(
          (row) => row.recipeId === request.recipeId && !row.parentId
        );
      if (request.collection === 'replies')
        rows = rows.filter(
          (row) =>
            row.recipeId === request.recipeId &&
            row.parentId === request.parentId
        );
      const query =
        request.query?.toLowerCase().trim().split(/\s+/).filter(Boolean) || [];
      rows = rows.filter((row) => {
        if (
          request.fingerprint &&
          row.recipeFingerprint !== request.fingerprint
        )
          return false;
        if (request.nameKey && row.recipeNameKey !== request.nameKey)
          return false;
        if (request.status === 'Hidden' && !row.isHidden) return false;
        if (request.status === 'Visible' && row.isHidden) return false;
        if (
          request.collection === 'adminUsers' &&
          request.status &&
          request.status !== 'All'
        ) {
          const state = row.isDeleted
            ? 'Deleted'
            : row.isBanned
              ? 'Banned'
              : row.contentHidden
                ? 'Content hidden'
                : row.enabled
                  ? 'Active'
                  : 'Disabled';
          if (state !== request.status) return false;
        }
        if (
          request.collection === 'adminAudit' &&
          request.status &&
          request.status !== 'All'
        ) {
          const category = /transfer/i.test(row.action)
            ? 'Reassignments'
            : /delete/i.test(row.action)
              ? 'Deletions'
              : 'Moderation';
          if (category !== request.status) return false;
        }
        const text = [
          row.name,
          row.description,
          row.tags,
          row.createdBy,
          row.content,
          row.author,
          request.collection.startsWith('admin')
            ? [
                row.id,
                row.username,
                row.email,
                row.userId,
                row.action,
                row.targetType,
                row.targetId,
              ]
            : [],
        ]
          .flat(2)
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return (
          query.every((word) => text.includes(word)) &&
          (request.tags || []).every((tag) =>
            row.tags?.some(
              (candidate: string) =>
                candidate.toLowerCase() === tag.toLowerCase()
            )
          )
        );
      });
      rows = [...rows].sort(
        (a, b) =>
          ((a.createdAt || '').localeCompare(b.createdAt || '') ||
            a.id.localeCompare(b.id)) * (request.order === 'asc' ? 1 : -1)
      );
      const offset = Number(request.nextToken || 0);
      const size = Math.min(request.limit || 24, 24);
      const items = rows.slice(offset, offset + size);
      return {
        data: {
          items: structuredClone(items),
          profiles: structuredClone(
            profileRows.filter((profile) =>
              items.some((row) => row.ownerId === profile.userId)
            )
          ),
          nextToken: offset + size < rows.length ? String(offset + size) : null,
        },
      };
    },
    listAdminUsers: async () => ({
      data: structuredClone(
        tables.UserProfile.map((profile) => ({
          ...profile,
          enabled: true,
          status: 'CONFIRMED',
        }))
      ),
    }),
  },
  mutations: {
    async adminActions({
      action,
      userId,
      transfers,
    }: {
      action: string;
      userId?: string;
      transfers?: { recipeId: string; newOwnerId: string }[];
    }) {
      if (sessionStorage.getItem('arcaneKitchen.previewRole') !== 'admin')
        return {
          data: null,
          errors: [{ message: 'Administrator access is required.' }],
        };
      if (action === 'transferOwnership') {
        for (const transfer of transfers || []) {
          const recipe = tables.Recipe.find(
            (row) => row.id === transfer.recipeId
          );
          const destination = tables.UserProfile.find(
            (row) =>
              row.userId === transfer.newOwnerId &&
              !row.isBanned &&
              !row.isDeleted
          );
          if (!recipe || !destination)
            return {
              data: {
                success: false,
                message: 'Transfer destination is unavailable.',
              },
            };
          recipe.ownerId = destination.userId;
          recipe.createdBy = `@${destination.username}`;
        }
      } else {
        const profile = tables.UserProfile.find((row) => row.userId === userId);
        if (!profile)
          return {
            data: { success: false, message: 'Account is unavailable.' },
          };
        if (action === 'ban') profile.isBanned = true;
        if (action === 'unban' || action === 'restore')
          profile.isBanned = false;
        if (action === 'delete') profile.isDeleted = true;
        if (action === 'restore') profile.isDeleted = false;
        if (
          [
            'ban',
            'delete',
            'hideContent',
            'restoreContent',
            'restore',
          ].includes(action)
        ) {
          const hidden = ['ban', 'delete', 'hideContent'].includes(action);
          profile.contentHidden = hidden;
          tables.Recipe.filter((row) => row.ownerId === userId).forEach(
            (row) => (row.isHidden = hidden)
          );
          tables.Comment.filter((row) => row.userId === userId).forEach(
            (row) => (row.isHidden = hidden)
          );
        }
      }
      tables.AdminAuditLog.push({
        id: crypto.randomUUID(),
        actorUserId: 'preview-cook-0',
        action,
        targetType: action === 'transferOwnership' ? 'Recipe' : 'User',
        targetId: userId || transfers?.[0]?.recipeId,
        createdAt: new Date().toISOString(),
      });
      persistPreviewData();
      return { data: { success: true, message: 'Preview records updated.' } };
    },
  },
  models: Object.fromEntries(
    Object.entries(tables).map(([name, rows]) => [
      name,
      {
        ...(name === 'RecipeIngredient'
          ? {
              recipeIngredientsByRecipe: async ({
                recipeId,
              }: {
                recipeId: string;
              }) => ({
                data: structuredClone(
                  rows.filter((row) => row.recipeId === recipeId)
                ),
                nextToken: null,
              }),
            }
          : {}),
        list: async (options?: { filter?: Row }) => {
          if (scenarios.get(name) === 'error')
            return {
              data: [],
              errors: [{ message: 'Private preview backend diagnostic.' }],
            };
          return {
            data: structuredClone(
              rows.filter((row) => matches(row, options?.filter))
            ),
            nextToken: null,
          };
        },
        get: async ({ id }: { id: string }) => ({
          data: structuredClone(rows.find((row) => row.id === id) ?? null),
        }),
        create: async (input: Row) => {
          const row = {
            ...structuredClone(input),
            id: input.id || crypto.randomUUID(),
            createdAt: new Date().toISOString(),
          };
          rows.push(row);
          persistPreviewData();
          return { data: structuredClone(row) };
        },
        update: async (input: Row) => {
          const row = rows.find((row) => row.id === input.id);
          if (!row)
            return {
              data: null,
              errors: [{ message: 'Preview record not found.' }],
            };
          Object.assign(row, structuredClone(input), {
            updatedAt: new Date().toISOString(),
          });
          persistPreviewData();
          return { data: structuredClone(row) };
        },
        delete: async ({ id }: { id: string }) => {
          const index = rows.findIndex((row) => row.id === id);
          const data =
            index >= 0 ? structuredClone(rows.splice(index, 1)[0]) : null;
          persistPreviewData();
          return { data };
        },
      },
    ])
  ),
};

export const getPreviewProfile = () =>
  tables.UserProfile.find((profile) => profile.userId === 'preview-cook-0') ||
  previewSeedUser;
