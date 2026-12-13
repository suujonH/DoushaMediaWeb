/**
 * Typed client for the DoushaMedia Backend extension API (`/dousha/v1`).
 * Framework-agnostic on purpose (only needs `fetch`), so it can be unit tested in isolation.
 * Reactive wiring (probing after login, current server/token) lives in `#/composables/use-dousha.ts`.
 */

export const DOUSHA_API_PREFIX = '/dousha/v1';

/**
 * Library presentation category (only affects the UI)
 */
export type DoushaCategory = 'Video' | 'Music' | 'Photo' | 'Mixed';

export type DoushaItemKind = 'Collection' | 'Session' | 'Video' | 'Image' | 'Audio';

export interface DoushaCatalogVersion {
  version: string | number;
  /**
   * Unix milliseconds
   */
  generatedAt?: number | string;
}

export interface DoushaLibrary {
  id: string;
  name: string;
  category: DoushaCategory;
  sortOrder: number;
}

export interface DoushaImageRef {
  /**
   * Primary / Backdrop / Thumb / Logo / Banner
   */
  type: string;
  imageId: string;
  ordinal?: number;
  width?: number;
  height?: number;
}

export interface DoushaItem {
  id: string;
  kind: DoushaItemKind;
  name: string;
  sortOrder?: number;
  libraryId?: string;
  parentId?: string | null;
  sortName?: string | null;
  overview?: string | null;
  year?: number | null;
  /**
   * Duration in milliseconds (Video / Audio)
   */
  duration?: number | null;
  childCount?: number | null;
  images?: DoushaImageRef[] | null;
  /**
   * Shortcut for the main image (mostly for kind = Image)
   */
  imageId?: string | null;
  width?: number | null;
  height?: number | null;
  userData?: DoushaUserData | null;
}

export interface DoushaUserData {
  played: boolean;
  isFavorite: boolean;
  playbackPositionTicks: number;
}

export interface DoushaTrack {
  index: number;
  url: string;
  [key: string]: unknown;
}

/**
 * Response of GET /items/{id}/media
 */
export interface DoushaMediaInfo {
  masterUrl: string;
  duration: number;
  video: Record<string, unknown>[];
  audio: DoushaTrack[];
  subtitles: DoushaTrack[];
  chapters: Record<string, unknown>[];
  trickplay: {
    width: number;
    height: number;
    tileColumns: number;
    tileRows: number;
    intervalMs: number;
    tiles: { index: number; imageId: string }[];
  }[];
}

export interface DoushaChildrenQuery {
  kinds?: DoushaItemKind[];
  sort?: string;
}

export interface DoushaClientOptions {
  /**
   * Server address, as used for the Jellyfin API (e.g. https://media.example.com)
   */
  baseUrl: string;
  /**
   * Jellyfin access token of the current user
   */
  token?: string;
  fetch?: typeof fetch;
}

export class DoushaApiError extends Error {
  public constructor(public readonly status: number, url: string) {
    super(`Dousha API request failed (${status}): ${url}`);
    this.name = 'DoushaApiError';
  }
}

/**
 * Order in which kind groups are shown on a Session page
 */
export const DOUSHA_KIND_ORDER: readonly DoushaItemKind[] = ['Video', 'Image', 'Audio', 'Session', 'Collection'];

/**
 * Accepts both a bare array and the common `{ items }` / `{ Items }` envelopes.
 */
export function normalizeList<T>(data: unknown): T[] {
  if (Array.isArray(data)) {
    return data as T[];
  }

  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    const list = obj.items ?? obj.Items;

    if (Array.isArray(list)) {
      return list as T[];
    }
  }

  return [];
}

/**
 * Compares ids ignoring case and dashes (Jellyfin uses dashless GUIDs, the catalog uses plain UUIDs).
 */
export function isSameId(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) {
    return false;
  }

  const norm = (id: string) => id.replaceAll('-', '').toLowerCase();

  return norm(a) === norm(b);
}

/**
 * Stable sort by the server's sortOrder, then by sort name / name.
 */
export function sortBySortOrder<T extends Pick<DoushaItem, 'sortOrder' | 'name'> & { sortName?: string | null }>(
  items: readonly T[]
): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .toSorted((a, b) =>
      (a.item.sortOrder ?? 0) - (b.item.sortOrder ?? 0)
      || (a.item.sortName ?? a.item.name).localeCompare(b.item.sortName ?? b.item.name)
      || a.index - b.index
    )
    .map(({ item }) => item);
}

export interface DoushaKindGroup {
  kind: DoushaItemKind;
  items: DoushaItem[];
}

/**
 * Groups children by kind (in `DOUSHA_KIND_ORDER`), keeping the server's sortOrder inside each group.
 * Empty groups are omitted.
 */
export function groupChildrenByKind(items: readonly DoushaItem[]): DoushaKindGroup[] {
  const sorted = sortBySortOrder(items);
  const known = DOUSHA_KIND_ORDER.map(kind => ({
    kind,
    items: sorted.filter(i => i.kind === kind)
  }));
  const unknown = sorted.filter(i => !DOUSHA_KIND_ORDER.includes(i.kind));

  return [...known, ...(unknown.length > 0 ? [{ kind: unknown[0]!.kind, items: unknown }] : [])]
    .filter(g => g.items.length > 0);
}

/**
 * Id of the image to show for an item: explicit imageId, then the Primary image, then any image.
 */
export function getPrimaryImageId(item: Pick<DoushaItem, 'imageId' | 'images'>): string | undefined {
  return item.imageId
    ?? item.images?.find(i => i.type === 'Primary')?.imageId
    ?? item.images?.[0]?.imageId
    ?? undefined;
}

export class DoushaClient {
  private readonly _baseUrl: string;
  private readonly _token?: string;
  private readonly _fetch: typeof fetch;

  public constructor(options: DoushaClientOptions) {
    let base = options.baseUrl.trim();

    while (base.endsWith('/')) {
      base = base.slice(0, -1);
    }

    this._baseUrl = base;
    this._token = options.token;
    this._fetch = options.fetch ?? fetch.bind(globalThis);
  }

  private async _get<T>(path: string, query?: Record<string, string | undefined>, signal?: AbortSignal): Promise<T> {
    const url = this.url(path, query);
    const headers: Record<string, string> = { Accept: 'application/json' };

    if (this._token) {
      headers.Authorization = `MediaBrowser Token="${this._token}"`;
    }

    const response = await this._fetch(url, { headers, signal });

    if (!response.ok) {
      throw new DoushaApiError(response.status, url);
    }

    return await response.json() as T;
  }

  /**
   * Full URL of an API path (path relative to /dousha/v1)
   */
  public url(path: string, query?: Record<string, string | undefined>): string {
    const relative = path.startsWith('/') ? path : `/${path}`;
    const url = `${this._baseUrl}${DOUSHA_API_PREFIX}${relative}`;
    const params = new URLSearchParams();
    const entries = Object.entries(query ?? {});

    for (const [key, value] of entries) {
      if (value !== undefined && value !== '') {
        params.set(key, value);
      }
    }

    const qs = params.toString();

    return qs ? `${url}?${qs}` : url;
  }

  public async getCatalogVersion(signal?: AbortSignal): Promise<DoushaCatalogVersion> {
    return await this._get<DoushaCatalogVersion>('/catalog/version', undefined, signal);
  }

  public async getLibraries(signal?: AbortSignal): Promise<DoushaLibrary[]> {
    return normalizeList<DoushaLibrary>(await this._get('/libraries', undefined, signal));
  }

  public async getItem(id: string, signal?: AbortSignal): Promise<DoushaItem> {
    return await this._get<DoushaItem>(`/items/${encodeURIComponent(id)}`, undefined, signal);
  }

  /**
   * Children of an item, including Image / Audio, in the server's sortOrder
   */
  public async getChildren(id: string, query: DoushaChildrenQuery = {}, signal?: AbortSignal): Promise<DoushaItem[]> {
    const data = await this._get(`/items/${encodeURIComponent(id)}/children`, {
      kinds: query.kinds?.join(','),
      sort: query.sort
    }, signal);

    return sortBySortOrder(normalizeList<DoushaItem>(data));
  }

  /**
   * Playback info (master URL, tracks, chapters, trickplay)
   */
  public async getMedia<T = DoushaMediaInfo>(id: string, signal?: AbortSignal): Promise<T> {
    return await this._get<T>(`/items/${encodeURIComponent(id)}/media`, undefined, signal);
  }

  /**
   * URL usable directly in `<img src>`: the token goes in the query (Jellyfin style),
   * since image tags can't send headers.
   * `full` asks for the large (2560) variant instead of the default (1280) one.
   */
  public imageUrl(imageId: string, full = false): string {
    return this.url(`/images/${encodeURIComponent(imageId)}`, {
      api_key: this._token,
      full: full ? '1' : undefined
    });
  }

  /**
   * Returns the catalog version if the server implements the extension API, undefined otherwise.
   * Never throws: any failure means "plain Jellyfin server".
   */
  public async probe(signal?: AbortSignal): Promise<DoushaCatalogVersion | undefined> {
    try {
      const info: unknown = await this.getCatalogVersion(signal);

      return typeof info === 'object' && info !== null && 'version' in info
        ? info as DoushaCatalogVersion
        : undefined;
    } catch {
      return undefined;
    }
  }
}
