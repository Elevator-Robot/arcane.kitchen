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
    const result = await listAllModelPages<any>((nextToken) =>
      client.models.RecipeIngredient.list({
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
  return Promise.all(
    links.map(async (link) => {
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
      return {
        name: ingredient.name,
        amount: typeof quantity?.amount === 'string' ? quantity.amount : '',
        unit: typeof quantity?.unit === 'string' ? quantity.unit : '',
      };
    })
  );
}
import { listAllModelPages, requireModelResult } from './modelPages';
