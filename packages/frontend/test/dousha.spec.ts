import { describe, test, expect, vi } from 'vitest';
import {
  DoushaApiError,
  DoushaClient,
  getPrimaryImageId,
  groupChildrenByKind,
  isSameId,
  normalizeList,
  sortBySortOrder,
  type DoushaItem
} from '../src/utils/dousha.ts';

/**
 * JSON response for the fetch mock
 */
function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

/**
 * Builds a minimal catalog item
 */
function item(id: string, kind: DoushaItem['kind'], sortOrder: number, name = id): DoushaItem {
  return { id, kind, sortOrder, name };
}

describe('DoushaClient', () => {
  test('builds URLs under /dousha/v1 and trims trailing slashes', () => {
    const client = new DoushaClient({ baseUrl: 'https://media.example.com/', token: 't' });

    expect(client.url('/libraries')).toBe('https://media.example.com/dousha/v1/libraries');
    expect(client.url('items/a', { kinds: 'Video,Image', sort: undefined }))
      .toBe('https://media.example.com/dousha/v1/items/a?kinds=Video%2CImage');
  });

  test('sends the Jellyfin token header', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse({ version: 3, generatedAt: 1 })));
    const client = new DoushaClient({ baseUrl: 'https://s', token: 'abc', fetch: fetchMock });

    await expect(client.getCatalogVersion()).resolves.toEqual({ version: 3, generatedAt: 1 });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];

    expect(url).toBe('https://s/dousha/v1/catalog/version');
    expect((init.headers as Record<string, string>).Authorization).toBe('MediaBrowser Token="abc"');
  });

  test('getChildren passes kinds and returns items in sortOrder', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse({
      items: [item('b', 'Image', 2), item('a', 'Video', 1), item('c', 'Audio', 0)]
    })));
    const client = new DoushaClient({ baseUrl: 'https://s', fetch: fetchMock });
    const children = await client.getChildren('x y', { kinds: ['Video', 'Image', 'Audio'] });

    expect(fetchMock.mock.calls[0]![0]).toBe('https://s/dousha/v1/items/x%20y/children?kinds=Video%2CImage%2CAudio');
    expect(children.map(c => c.id)).toEqual(['c', 'a', 'b']);
  });

  test('throws DoushaApiError on HTTP errors', async () => {
    const client = new DoushaClient({ baseUrl: 'https://s', fetch: () => Promise.resolve(jsonResponse({}, 404)) });

    await expect(client.getItem('1')).rejects.toBeInstanceOf(DoushaApiError);
    await expect(client.getItem('1')).rejects.toMatchObject({ status: 404 });
  });

  test('probe returns undefined for plain Jellyfin servers', async () => {
    const notFound = new DoushaClient({ baseUrl: 'https://s', fetch: () => Promise.resolve(jsonResponse({}, 404)) });
    const networkError = new DoushaClient({
      baseUrl: 'https://s',
      fetch: () => Promise.reject(new TypeError('network'))
    });
    const wrongShape = new DoushaClient({ baseUrl: 'https://s', fetch: () => Promise.resolve(jsonResponse({ foo: 1 })) });
    const dousha = new DoushaClient({ baseUrl: 'https://s', fetch: () => Promise.resolve(jsonResponse({ version: '7' })) });

    await expect(notFound.probe()).resolves.toBeUndefined();
    await expect(networkError.probe()).resolves.toBeUndefined();
    await expect(wrongShape.probe()).resolves.toBeUndefined();
    await expect(dousha.probe()).resolves.toEqual({ version: '7' });
  });

  test('imageUrl carries the token as api_key', () => {
    expect(new DoushaClient({ baseUrl: 'https://s', token: 'k' }).imageUrl('abc'))
      .toBe('https://s/dousha/v1/images/abc?api_key=k');
    expect(new DoushaClient({ baseUrl: 'https://s' }).imageUrl('abc'))
      .toBe('https://s/dousha/v1/images/abc');
  });

  test('imageUrl adds full=1 only when the large variant is requested', () => {
    const client = new DoushaClient({ baseUrl: 'https://s', token: 'k' });

    expect(client.imageUrl('abc', true)).toBe('https://s/dousha/v1/images/abc?api_key=k&full=1');
    expect(client.imageUrl('abc', false)).toBe('https://s/dousha/v1/images/abc?api_key=k');
    expect(new DoushaClient({ baseUrl: 'https://s' }).imageUrl('abc', true))
      .toBe('https://s/dousha/v1/images/abc?full=1');
  });

  test('getLibraries accepts a bare array', async () => {
    const libs = [{ id: '1', name: 'A', category: 'Photo', sortOrder: 0 }];
    const client = new DoushaClient({ baseUrl: 'https://s', fetch: () => Promise.resolve(jsonResponse(libs)) });

    await expect(client.getLibraries()).resolves.toEqual(libs);
  });
});

describe('helpers', () => {
  test('normalizeList', () => {
    expect(normalizeList([1])).toEqual([1]);
    expect(normalizeList({ items: [2] })).toEqual([2]);
    expect(normalizeList({ Items: [3] })).toEqual([3]);
    expect(normalizeList(undefined)).toEqual([]);
    expect(normalizeList({ foo: 1 })).toEqual([]);
  });

  test('sortBySortOrder is stable and falls back to names', () => {
    const sorted = sortBySortOrder([
      item('z', 'Video', 1, 'b'),
      item('y', 'Video', 1, 'a'),
      item('x', 'Video', 0, 'c')
    ]);

    expect(sorted.map(i => i.id)).toEqual(['x', 'y', 'z']);
  });

  test('groupChildrenByKind keeps kind order and sortOrder inside groups', () => {
    const groups = groupChildrenByKind([
      item('a1', 'Audio', 0),
      item('i2', 'Image', 5),
      item('v1', 'Video', 3),
      item('i1', 'Image', 1)
    ]);

    expect(groups.map(g => g.kind)).toEqual(['Video', 'Image', 'Audio']);
    expect(groups[1]!.items.map(i => i.id)).toEqual(['i1', 'i2']);
  });

  test('getPrimaryImageId', () => {
    expect(getPrimaryImageId({ imageId: 'direct' })).toBe('direct');
    expect(getPrimaryImageId({ images: [{ type: 'Thumb', imageId: 't' }, { type: 'Primary', imageId: 'p' }] })).toBe('p');
    expect(getPrimaryImageId({ images: [{ type: 'Thumb', imageId: 't' }] })).toBe('t');
    expect(getPrimaryImageId({})).toBeUndefined();
  });

  test('isSameId ignores dashes and case', () => {
    expect(isSameId('0A1B2C3D-0000-1111-2222-333344445555', '0a1b2c3d000011112222333344445555')).toBe(true);
    expect(isSameId('a', 'b')).toBe(false);
    expect(isSameId(undefined, 'b')).toBe(false);
  });
});
