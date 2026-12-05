import { describe, expect, it, vi } from 'vitest';
import {
  formatRecipeIngredient,
  loadRecipeIngredients,
  readRecipeIngredients,
} from '../recipeIngredients';

const ingredients = [{ name: 'Flour', amount: '500', unit: 'g' }];

describe('recipe ingredient storage', () => {
  it('reads new ingredients without any extra backend requests', async () => {
    const client = { models: {} };
    expect(
      await loadRecipeIngredients(
        client,
        { id: 'bread', ingredients: JSON.stringify(ingredients) },
        false
      )
    ).toEqual(ingredients);
    expect(formatRecipeIngredient(ingredients[0])).toBe('500 g Flour');
    expect(
      await loadRecipeIngredients(
        client,
        { id: 'bread', ingredients: [] },
        false
      )
    ).toEqual([]);
  });

  it('reads all legacy ingredient pages with guest authorization', async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce({ data: [], nextToken: 'next' })
      .mockResolvedValueOnce({
        data: [
          { ingredientId: 'flour', quantity: '{"amount":"500","unit":"g"}' },
        ],
      });
    const get = vi.fn().mockResolvedValue({ data: { name: 'Flour' } });
    const client = {
      models: { RecipeIngredient: { list }, Ingredient: { get } },
    };
    expect(await loadRecipeIngredients(client, { id: 'bread' }, false)).toEqual(
      ingredients
    );
    expect(list).toHaveBeenLastCalledWith(
      expect.objectContaining({ nextToken: 'next', authMode: 'identityPool' })
    );
    expect(get).toHaveBeenCalledWith(
      { id: 'flour' },
      { authMode: 'identityPool' }
    );
  });

  it('never silently drops inaccessible ingredients from the editor', async () => {
    const client = {
      models: {
        RecipeIngredient: {
          list: vi
            .fn()
            .mockResolvedValue({ data: [{ ingredientId: 'flour' }] }),
        },
        Ingredient: {
          get: vi
            .fn()
            .mockResolvedValue({ data: null, errors: [{ message: 'denied' }] }),
        },
      },
    };
    await expect(
      loadRecipeIngredients(client, { id: 'bread' }, true)
    ).rejects.toThrow('denied');
  });

  it('distinguishes legacy data from invalid new data', () => {
    expect(readRecipeIngredients(null)).toBeNull();
    expect(() => readRecipeIngredients('{"bad":true}')).toThrow();
    expect(() =>
      readRecipeIngredients([{ name: 'missing quantity' }])
    ).toThrow();
  });
});
