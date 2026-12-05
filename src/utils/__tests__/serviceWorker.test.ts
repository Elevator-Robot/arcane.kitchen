import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('service worker cache isolation', () => {
  let listeners: Record<string, (event: any) => void>;
  let cache: { put: ReturnType<typeof vi.fn> };
  let storage: {
    keys: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    match: ReturnType<typeof vi.fn>;
    open: ReturnType<typeof vi.fn>;
  };
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    listeners = {};
    cache = { put: vi.fn().mockResolvedValue(undefined) };
    storage = {
      keys: vi
        .fn()
        .mockResolvedValue([
          'another-app',
          'arcane-kitchen-v4',
          'arcane-kitchen-v5',
        ]),
      delete: vi.fn().mockResolvedValue(true),
      match: vi.fn().mockResolvedValue(undefined),
      open: vi.fn().mockResolvedValue(cache),
    };
    fetchMock = vi.fn().mockImplementation(async () => new Response('network'));
    runInNewContext(readFileSync('public/sw.js', 'utf8'), {
      self: {
        location: { origin: 'https://kitchen.test' },
        clients: { claim: vi.fn() },
        addEventListener: (name: string, listener: (event: any) => void) => {
          listeners[name] = listener;
        },
      },
      caches: storage,
      fetch: fetchMock,
      URL,
    });
  });

  it('only removes old Arcane Kitchen caches', async () => {
    const waitUntil = vi.fn();
    listeners.activate({ waitUntil });
    await waitUntil.mock.calls[0][0];
    expect(storage.delete.mock.calls).toEqual([['arcane-kitchen-v4']]);
  });

  it('never caches arbitrary same-origin API responses', () => {
    const respondWith = vi.fn();
    listeners.fetch({
      request: {
        method: 'GET',
        url: 'https://kitchen.test/api/private',
        mode: 'cors',
      },
      respondWith,
    });
    expect(respondWith).not.toHaveBeenCalled();
  });

  it('fetches deployment configuration without using the cache', async () => {
    const respondWith = vi.fn();
    const request = {
      method: 'GET',
      url: 'https://kitchen.test/amplify_outputs.json',
    };
    listeners.fetch({ request, respondWith });
    await respondWith.mock.calls[0][0];
    expect(fetchMock).toHaveBeenCalledWith(request, { cache: 'no-store' });
    expect(storage.match).not.toHaveBeenCalled();
    expect(storage.open).not.toHaveBeenCalled();
  });

  it('keeps cache writes alive after returning an asset response', async () => {
    const waitUntil = vi.fn(),
      respondWith = vi.fn();
    listeners.fetch({
      request: {
        method: 'GET',
        url: 'https://kitchen.test/assets/app-hash.js',
        mode: 'cors',
      },
      waitUntil,
      respondWith,
    });
    await respondWith.mock.calls[0][0];
    await Promise.all(waitUntil.mock.calls.map(([work]) => work));
    expect(waitUntil).toHaveBeenCalledTimes(1);
    expect(cache.put).toHaveBeenCalledTimes(1);
  });
});
