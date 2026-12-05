import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  deleteRecipeDraft,
  EMPTY_RECIPE_DRAFT,
  listRecipeDrafts,
  loadRecipeDraftsForOwner,
  saveRecipeDraft,
  checkpointRecipeDraft,
} from '../recipeDrafts';

describe('local recipe draft integrity', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('indexedDB', new IDBFactory());
  });

  const save = (id: string, ownerId = 'cook') =>
    saveRecipeDraft({
      ownerId,
      draftId: id,
      draft: { ...EMPTY_RECIPE_DRAFT, name: id },
    });

  it('keeps concurrent draft saves instead of rewriting the entire store', async () => {
    await Promise.all([
      save('bread'),
      save('soup'),
      save('pie', 'another-cook'),
    ]);
    expect((await listRecipeDrafts()).map((draft) => draft.id).sort()).toEqual([
      'bread',
      'pie',
      'soup',
    ]);
  });

  it('does not resurrect a deleted draft during another save', async () => {
    await save('bread');
    await Promise.all([deleteRecipeDraft('cook', 'bread'), save('soup')]);
    expect((await listRecipeDrafts()).map((draft) => draft.id)).toEqual([
      'soup',
    ]);
  });

  it('finds fallback drafts after IndexedDB becomes available again', async () => {
    const factory = indexedDB;
    vi.stubGlobal('indexedDB', undefined);
    await save('fallback');
    vi.stubGlobal('indexedDB', factory);
    expect((await loadRecipeDraftsForOwner('cook'))[0].id).toBe('fallback');
  });

  it('restores a synchronous pagehide checkpoint even in the same clock tick as IndexedDB', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1000);
    try {
      await save('bread');
      checkpointRecipeDraft({
        ownerId: 'cook',
        draftId: 'bread',
        draft: { ...EMPTY_RECIPE_DRAFT, name: 'Latest keystroke' },
      });
      const records = await loadRecipeDraftsForOwner('cook');
      expect(records).toHaveLength(1);
      expect(records[0].draft.name).toBe('Latest keystroke');
      await deleteRecipeDraft('cook', 'bread');
      expect(await loadRecipeDraftsForOwner('cook')).toEqual([]);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('does not discard a valid fallback draft because a different row is malformed', async () => {
    localStorage.setItem(
      'arcaneKitchen.recipeDrafts',
      JSON.stringify([
        { id: 'bad', draft: null },
        {
          id: 'old',
          ownerId: 'cook',
          draft: { name: 'Legacy bread' },
          updatedAt: 1,
        },
      ])
    );
    const drafts = await loadRecipeDraftsForOwner('cook');
    expect(drafts).toHaveLength(1);
    expect(drafts[0].draft.utensils).toEqual([]);
    expect(drafts[0].draft.name).toBe('Legacy bread');
  });
});
