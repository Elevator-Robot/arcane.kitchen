import { describe, expect, it, vi } from 'vitest';
import {
  browseCollection,
  hasBrowseApi,
  iterateCollectionPages,
  mergeCollectionRows,
} from '../browseCollection';

describe('collection page boundaries', () => {
  it('never silently scans models when a production deployment lacks the new API', async () => {
    const list = vi.fn();
    vi.stubEnv('MODE', 'production');
    try {
      const client = { queries: {}, models: { Recipe: { list } } };
      expect(hasBrowseApi(client)).toBe(true);
      await expect(
        browseCollection(client, { collection: 'recipes' })
      ).rejects.toThrow('API is unavailable');
      expect(list).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it('makes exactly one request and preserves an empty continuation page', async () => {
    const query = vi.fn().mockResolvedValue({
      data: JSON.stringify({ items: [], nextToken: 'next' }),
    });
    const result = await browseCollection(
      { queries: { browseCollection: query } },
      { collection: 'recipes', limit: 24 },
      'identityPool'
    );
    expect(result).toEqual({ items: [], nextToken: 'next' });
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][1]).toEqual({ authMode: 'identityPool' });
  });
  it('rejects GraphQL errors, malformed pages, and a stuck cursor', async () => {
    const query = vi.fn();
    const client = { queries: { browseCollection: query } };
    query.mockResolvedValue({
      data: null,
      errors: [{ message: 'Private diagnostic' }],
    });
    await expect(
      browseCollection(client, { collection: 'recipes' })
    ).rejects.toThrow('Private diagnostic');
    query.mockResolvedValue({ data: { items: null } });
    await expect(
      browseCollection(client, { collection: 'recipes' })
    ).rejects.toThrow('valid page');
    query.mockResolvedValue({ data: { items: [], nextToken: 'same' } });
    await expect(
      browseCollection(client, { collection: 'recipes', nextToken: 'same' })
    ).rejects.toThrow('did not advance');
  });
  it('deduplicates retry and overlapping page records by actual ID', () => {
    expect(
      mergeCollectionRows(
        [{ id: 'a', value: 1 }],
        [
          { id: 'a', value: 2 },
          { id: 'b', value: 3 },
        ]
      )
    ).toEqual([
      { id: 'a', value: 2 },
      { id: 'b', value: 3 },
    ]);
  });
  it('streams maintenance pages including empty continuations without eager fetching', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({ data: { items: [], nextToken: 'second' } })
      .mockResolvedValueOnce({
        data: { items: [{ id: 'a' }], nextToken: null },
      });
    const iterator = iterateCollectionPages(
      { queries: { browseCollection: query } },
      { collection: 'ownedRecipes' }
    );
    expect(query).not.toHaveBeenCalled();
    expect((await iterator.next()).value).toEqual([]);
    expect(query).toHaveBeenCalledTimes(1);
    expect((await iterator.next()).value).toEqual([{ id: 'a' }]);
    expect(query).toHaveBeenCalledTimes(2);
  });
});
