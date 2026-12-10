<template>
  <div>
    <div
      v-if="loading"
      class="uno-py-8 uno-flex uno-justify-center">
      <JProgressCircular indeterminate />
    </div>
    <template v-else>
      <section
        v-for="group in groups"
        :key="group.kind"
        class="uno-mb-6">
        <h2 class="text-h6 uno-mb-2">
          {{ groupTitle(group.kind) }}
          <span class="text-caption uno-opacity-70">({{ group.items.length }})</span>
        </h2>
        <!-- Videos: the Jellyfin episode when available, so playback/progress keep working -->
        <VList
          v-if="group.kind === 'Video'"
          :lines="false"
          bg-color="transparent">
          <VListItem
            v-for="(video, index) in group.items"
            :key="video.id"
            :to="`/item/${episodeOf(video)?.Id ?? video.id}`">
            <VRow
              align="center"
              class="my-4">
              <VCol
                :class="{ 'py-1': $vuetify.display.smAndDown }"
                cols="12"
                md="4">
                <ItemCard
                  v-if="episodeOf(video)"
                  :class="{ 'mx-8 mt-8': $vuetify.display.smAndDown }"
                  :item="episodeOf(video)!" />
                <img
                  v-else-if="imageOf(video)"
                  :src="imageOf(video)"
                  :alt="video.name"
                  loading="lazy"
                  class="uno-rounded uno-w-full uno-aspect-video uno-object-cover">
              </VCol>
              <VCol
                :class="{ 'py-1': $vuetify.display.smAndDown }"
                cols="12"
                md="8">
                <VListItemTitle class="text-wrap">
                  {{ index + 1 }}. {{ video.name }}
                </VListItemTitle>
                <VListItemSubtitle class="text-wrap">
                  {{ episodeOf(video)?.Overview ?? video.overview }}
                </VListItemSubtitle>
              </VCol>
            </VRow>
          </VListItem>
        </VList>
        <DoushaImageGallery
          v-else-if="group.kind === 'Image'"
          :images="group.items"
          :client />
        <VList
          v-else-if="group.kind === 'Audio'"
          density="compact"
          bg-color="transparent">
          <VListItem
            v-for="(audio, index) in group.items"
            :key="audio.id"
            :active="playbackManager.currentItem.value?.Id === audio.id"
            @click="playAudio(group.items, index)">
            <template #prepend>
              <JIcon
                :class="playbackManager.currentItem.value?.Id === audio.id ? 'i-mdi:volume-high' : 'i-mdi:play'"
                class="uno-mr-3" />
            </template>
            <VListItemTitle>{{ audio.name }}</VListItemTitle>
            <template
              v-if="audio.duration"
              #append>
              <span class="text-caption">{{ formatTicks(msToTicks(audio.duration)) }}</span>
            </template>
          </VListItem>
        </VList>
        <VList
          v-else
          bg-color="transparent">
          <VListItem
            v-for="child in group.items"
            :key="child.id"
            :title="child.name"
            :to="`/item/${child.id}`" />
        </VList>
      </section>
      <p
        v-if="groups.length === 0"
        class="text-body-1 uno-opacity-70">
        {{ $t('libraryEmpty') }}
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { BaseItemKind, MediaType, type BaseItemDto } from '@jellyfin/sdk/lib/generated-client';
import { computed, shallowRef, watch } from 'vue';
import { useTranslation } from 'i18next-vue';
import {
  getPrimaryImageId,
  groupChildrenByKind,
  isSameId,
  type DoushaClient,
  type DoushaItem,
  type DoushaItemKind
} from '#/utils/dousha.ts';
import { formatTicks, msToTicks } from '#/utils/time.ts';
import { playbackManager } from '#/store/playback-manager.ts';
import { remote } from '#/plugins/remote/index.ts';
import { useSnackbar } from '#/composables/use-snackbar.ts';

const { sessionId, client, episodes = [] } = defineProps<{
  /**
   * Id of the Session (Jellyfin Season)
   */
  sessionId: string;
  client: DoushaClient;
  /**
   * Jellyfin episodes of the season, used for the video entries
   */
  episodes?: BaseItemDto[];
}>();

const { t } = useTranslation();
const children = shallowRef<DoushaItem[]>([]);
const loading = shallowRef(true);
const groups = computed(() => groupChildrenByKind(children.value));

watch(() => [sessionId, client] as const, async ([id, c], _, onCleanup) => {
  const controller = new AbortController();

  onCleanup(() => controller.abort());
  loading.value = true;

  try {
    children.value = await c.getChildren(id, {}, controller.signal);
  } catch (error) {
    if (!controller.signal.aborted) {
      console.error(error);
      useSnackbar(t('anErrorHappened'), 'error');
      children.value = [];
    }
  } finally {
    if (!controller.signal.aborted) {
      loading.value = false;
    }
  }
}, { immediate: true });

/**
 * Header of a kind group
 */
function groupTitle(kind: DoushaItemKind): string {
  switch (kind) {
    case 'Video': {
      return t('videos');
    }
    case 'Image': {
      return t('photos');
    }
    case 'Audio': {
      return t('songs');
    }
    default: {
      return t('collections');
    }
  }
}

/**
 * Jellyfin episode matching a catalog video, if Jellyfin lists it
 */
function episodeOf(video: DoushaItem): BaseItemDto | undefined {
  return episodes.find(e => isSameId(e.Id, video.id));
}

/**
 * Image URL of an item, if it has one
 */
function imageOf(item: DoushaItem): string | undefined {
  const id = getPrimaryImageId(item);

  return id ? client.imageUrl(id) : undefined;
}

/**
 * Minimal Jellyfin item for the audio player: the Backend serves Session audio through
 * the regular Jellyfin item/playback endpoints, they're only hidden from Jellyfin listings.
 */
function toAudioItem(audio: DoushaItem): BaseItemDto {
  return {
    Id: audio.id,
    Name: audio.name,
    Type: BaseItemKind.Audio,
    MediaType: MediaType.Audio,
    IsFolder: false,
    ParentId: sessionId,
    ServerId: remote.auth.currentServer.value?.Id,
    RunTimeTicks: audio.duration ? msToTicks(audio.duration) : undefined
  };
}

/**
 * Plays the clicked track and queues the rest of the list after it
 */
async function playAudio(list: DoushaItem[], index: number): Promise<void> {
  const [first, ...rest] = list.slice(index).map(a => toAudioItem(a));

  if (!first) {
    return;
  }

  await playbackManager.play({ item: first });

  for (const item of rest) {
    await playbackManager.addToQueue(item);
  }
}
</script>
