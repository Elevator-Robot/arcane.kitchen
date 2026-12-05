export type RecipeIngredient = {
  name: string;
  amount: string;
  unit: string;
};

/** null means a legacy recipe whose ingredients still live in the join models. */
export function readRecipeIngredients(
  value: unknown
): RecipeIngredient[] | null {
  if (value == null) return null;
  const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value;
  if (
    !Array.isArray(parsed) ||
    !parsed.every(
      (row) =>
        row &&
        typeof row === 'object' &&
        typeof row.name === 'string' &&
        typeof row.amount === 'string' &&
        typeof row.unit === 'string'
    )
  ) {
    throw new Error('Recipe ingredients could not be read.');
  }
  return parsed;
}

export function formatRecipeIngredient(ingredient: RecipeIngredient): string {
  return [ingredient.amount, ingredient.unit, ingredient.name]
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function loadRecipeIngredients(
  client: any,
  recipe: { id: string; ingredients?: unknown },
  isAuthenticated: boolean
): Promise<RecipeIngredient[]> {
  const stored = readRecipeIngredients(recipe.ingredients);
  if (stored) return stored;
  const authModes = isAuthenticated
    ? (['userPool', 'identityPool'] as const)
    : (['identityPool'] as const);
  let links: any[] = [];
  let authMode: 'userPool' | 'identityPool' = authModes[0];
  for (const mode of authModes) {
    authMode = mode;
    const indexed = client.models.RecipeIngredient.recipeIngredientsByRecipe;
    if (
      (import.meta.env.PROD || import.meta.env.MODE !== 'test') &&
      typeof indexed !== 'function'
    )
      throw new Error(
        'The ingredient index is unavailable. Reload after the deployment completes.'
      );
    const result = await listAllModelPages<any>((nextToken) =>
      typeof indexed === 'function'
        ? indexed(
            { recipeId: recipe.id },
            { authMode: mode, nextToken, limit: 50 }
          )
        : client.models.RecipeIngredient.list({
            filter: { recipeId: { eq: recipe.id } },
            authMode: mode,
            nextToken,
          })
    );
    if (
      mode !== authModes[authModes.length - 1] &&
      result.errors?.some((error) =>
        error.message?.toLowerCase().includes('not authorized')
      )
    )
      continue;
    links = requireModelResult(result);
    break;
  }
  const rows: RecipeIngredient[] = new Array(links.length);
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, links.length) }, async () => {
      while (cursor < links.length) {
        const index = cursor++;
        const link = links[index];
        const ingredient: { name: string } = requireModelResult(
          await client.models.Ingredient.get(
            { id: link.ingredientId },
            { authMode }
          )
        );
        if (typeof ingredient.name !== 'string')
          throw new Error('An ingredient could not be read.');
        const quantity =
          typeof link.quantity === 'string'
            ? JSON.parse(link.quantity)
            : link.quantity;
        rows[index] = {
          name: ingredient.name,
          amount: typeof quantity?.amount === 'string' ? quantity.amount : '',
          unit: typeof quantity?.unit === 'string' ? quantity.unit : '',
        };
      }
    })
  );
  return rows;
}
import { listAllModelPages, requireModelResult } from './modelPages';
