<template>
  <div>
    <VRow dense>
      <VCol
        v-for="(image, index) in images"
        :key="image.id"
        cols="6"
        sm="4"
        md="3"
        lg="2">
        <button
          type="button"
          class="uno-bg-black/20 uno-rounded uno-w-full uno-aspect-square uno-block uno-cursor-pointer uno-overflow-hidden"
          :title="image.name"
          @click="open(index)">
          <img
            v-if="srcOf(image)"
            :src="srcOf(image)"
            :alt="image.name"
            loading="lazy"
            decoding="async"
            class="uno-h-full uno-w-full uno-object-cover">
          <JIcon
            v-else
            class="i-mdi:image uno-text-4xl" />
        </button>
      </VCol>
    </VRow>
    <VDialog
      v-model="viewerOpen"
      fullscreen
      scrim="black">
      <div
        v-if="current"
        ref="viewer"
        class="uno-bg-black uno-flex uno-h-full uno-w-full uno-items-center uno-justify-center uno-relative"
        tabindex="0"
        @keydown.left.prevent="step(-1)"
        @keydown.right.prevent="step(1)"
        @keydown.esc.prevent="viewerOpen = false">
        <img
          :src="srcOf(current, true)"
          :alt="current.name"
          class="uno-max-h-full uno-max-w-full uno-select-none uno-object-contain"
          @click="step(1)">
        <div class="uno-text-white uno-p-2 uno-flex uno-items-center uno-left-0 uno-right-0 uno-top-0 uno-absolute">
          <span class="uno-px-2 uno-truncate">
            {{ current.name }} ({{ currentIndex + 1 }} / {{ images.length }})
          </span>
          <VSpacer />
          <VBtn
            icon
            variant="text"
            color="white"
            @click="viewerOpen = false">
            <JIcon class="i-mdi:close" />
          </VBtn>
        </div>
        <VBtn
          v-if="images.length > 1"
          icon
          variant="text"
          color="white"
          :aria-label="$t('previous')"
          class="uno-left-2 uno-top-1/2 uno-absolute"
          @click.stop="step(-1)">
          <JIcon class="i-mdi:chevron-left uno-text-4xl" />
        </VBtn>
        <VBtn
          v-if="images.length > 1"
          icon
          variant="text"
          color="white"
          :aria-label="$t('next')"
          class="uno-right-2 uno-top-1/2 uno-absolute"
          @click.stop="step(1)">
          <JIcon class="i-mdi:chevron-right uno-text-4xl" />
        </VBtn>
      </div>
    </VDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from 'vue';
import { getPrimaryImageId, type DoushaClient, type DoushaItem } from '#/utils/dousha.ts';

const { images, client } = defineProps<{
  images: DoushaItem[];
  client: DoushaClient;
}>();

const viewerOpen = shallowRef(false);
const currentIndex = shallowRef(0);
const current = computed(() => images[currentIndex.value]);
const viewer = useTemplateRef<HTMLElement>('viewer');

/**
 * Image URL of an item (undefined when the item has no image yet); `full` selects the large variant
 */
function srcOf(image: DoushaItem, full = false): string | undefined {
  const id = getPrimaryImageId(image);

  return id ? client.imageUrl(id, full) : undefined;
}

/**
 * Opens the viewer on the given image
 */
async function open(index: number): Promise<void> {
  currentIndex.value = index;
  viewerOpen.value = true;
  await nextTick();
  viewer.value?.focus();
}

/**
 * Moves to the previous/next image, wrapping around
 */
function step(delta: number): void {
  const count = images.length;

  if (count > 0) {
    currentIndex.value = (currentIndex.value + delta + count) % count;
  }
}
</script>
