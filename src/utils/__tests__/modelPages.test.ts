import { describe, expect, it, vi } from 'vitest';
import { listAllModelPages, requireModelResult } from '../modelPages';

describe('model pagination', () => {
  it('follows empty filtered pages and includes every result', async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce({ data: [], nextToken: 'page-2' })
      .mockResolvedValueOnce({ data: [{ id: 'last' }], nextToken: null });
    expect(await listAllModelPages(load)).toEqual({ data: [{ id: 'last' }] });
    expect(load.mock.calls).toEqual([[undefined], ['page-2']]);
  });

  it('does not pass off partial data as a complete collection', async () => {
    const errors = [{ message: 'not authorized' }];
    const load = vi
      .fn()
      .mockResolvedValueOnce({ data: [{ id: 'first' }], nextToken: 'next' })
      .mockResolvedValueOnce({ data: [], errors });
    expect(await listAllModelPages(load)).toEqual({ data: [], errors });
  });

  it('rejects repeated continuation tokens rather than looping forever', async () => {
    const load = vi.fn().mockResolvedValue({ data: [], nextToken: 'same' });
    await expect(listAllModelPages(load)).rejects.toThrow('finish loading');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('rejects GraphQL mutation errors even when data is also present', () => {
    expect(() =>
      requireModelResult({
        data: { id: 'failed' },
        errors: [{ message: 'denied' }],
      })
    ).toThrow('denied');
    expect(() => requireModelResult({ data: null })).toThrow('did not return');
  });
});
