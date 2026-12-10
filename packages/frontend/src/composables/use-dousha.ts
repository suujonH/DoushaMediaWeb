import { computed, shallowRef } from 'vue';
import { remote } from '#/plugins/remote/index.ts';
import {
  DoushaClient,
  isSameId,
  type DoushaCatalogVersion,
  type DoushaLibrary
} from '#/utils/dousha.ts';

/**
 * Detection of the DoushaMedia extension API. The probe runs once per server/user (i.e. after login)
 * and is cached; when the server doesn't support it, every Dousha feature stays off and the client
 * behaves like stock jellyfin-vue.
 */
interface DoushaState {
  key: string;
  version?: DoushaCatalogVersion;
  libraries: DoushaLibrary[];
}

const _state = shallowRef<DoushaState>();
const _pending = new Map<string, Promise<DoushaState>>();

const _key = computed(() => {
  const server = remote.auth.currentServer.value;
  const userId = remote.auth.currentUserId.value;
  const token = remote.auth.currentUserToken.value;

  return server && userId && token ? `${server.PublicAddress}|${userId}` : undefined;
});

/**
 * Client for the current server and user, or undefined when not logged in
 */
export const doushaClient = computed(() => {
  const server = remote.auth.currentServer.value;
  const token = remote.auth.currentUserToken.value;

  return server && token ? new DoushaClient({ baseUrl: server.PublicAddress, token }) : undefined;
});

/**
 * Whether the current server supports the extension API (false until probed)
 */
export const isDoushaServer = computed(() =>
  !!_state.value && _state.value.key === _key.value && !!_state.value.version
);

export const doushaLibraries = computed(() =>
  isDoushaServer.value ? _state.value!.libraries : []
);

/**
 * Probes the server and, when supported, loads the library categories
 */
async function _probe(key: string, client: DoushaClient): Promise<DoushaState> {
  const version = await client.probe();
  let libraries: DoushaLibrary[] = [];

  if (version) {
    try {
      libraries = await client.getLibraries();
    } catch {
      libraries = [];
    }
  }

  return { key, version, libraries };
}

/**
 * Makes sure the probe for the current server/user ran and returns whether Dousha features are on.
 * Safe to call from many components: the request is only made once per login.
 */
export async function ensureDoushaProbe(): Promise<boolean> {
  const key = _key.value;
  const client = doushaClient.value;

  if (!key || !client) {
    return false;
  }

  if (_state.value?.key !== key) {
    let pending = _pending.get(key);

    if (!pending) {
      pending = _probe(key, client);
      _pending.clear();
      _pending.set(key, pending);
    }

    const result = await pending;

    if (_key.value === result.key) {
      _state.value = result;
    }
  }

  return isDoushaServer.value;
}

/**
 * Dousha library info for a Jellyfin library (CollectionFolder) id
 */
export function getDoushaLibrary(libraryId: string | null | undefined): DoushaLibrary | undefined {
  return libraryId ? doushaLibraries.value.find(l => isSameId(l.id, libraryId)) : undefined;
}
