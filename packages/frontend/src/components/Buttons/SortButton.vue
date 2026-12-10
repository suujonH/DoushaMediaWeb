<template>
  <VBtn
    icon
    :disabled="disabled"
    @click="emit('change', model[0], !ascending)">
    <JIcon
      v-if="ascending"
      :class="ascending ? 'i-mdi:sort-ascending' : 'i-mdi:sort-descending'" />
  </VBtn>
  <VBtn class="uno-my-2">
    {{ !$vuetify.display.smAndDown ? sortingLabel : undefined }}
    <JIcon
      v-if="!$vuetify.display.smAndDown"
      class="i-mdi:menu-down" />
    <JIcon
      v-else-if="current === 'Default'"
      class="i-mdi:sort" />
    <JIcon
      v-else-if="current === 'SortName'"
      class="i-mdi:sort-alphabetical-variant" />
    <JIcon
      v-else-if="current === 'CommunityRating'"
      class="i-mdi:numeric-9-plus-box-outline" />
    <JIcon
      v-else-if="current === 'PremiereDate'"
      class="i-mdi:calendar-range" />
    <VMenu :disabled="disabled">
      <VList
        v-model:selected="model"
        :items="items"
        class="filter-content"
        @update:selected="emit('change', model[0], ascending)" />
    </VMenu>
  </VBtn>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useTranslation } from 'i18next-vue';

const { ascending, disabled, defaultOrder } = defineProps<{
  ascending: boolean;
  disabled?: boolean;
  /**
   * Offer (and start with) the server's own order (DoushaMedia catalog sortOrder)
   */
  defaultOrder?: boolean;
}>();
const emit = defineEmits<{
  change: [sortBy: string, ascendingOrder: boolean];
}>();

const { t } = useTranslation();

const model = ref<string[]>([]);

const items = computed<Record<string, string>[]>(() => [
  ...(defaultOrder ? [{ title: t('defaultOrder'), value: 'Default' }] : []),
  { title: t('name'), value: 'SortName' },
  { title: t('rating'), value: 'CommunityRating' },
  { title: t('releaseDate'), value: 'PremiereDate' },
  { title: t('dateAdded'), value: 'DateCreated' },
  { title: t('datePlayed'), value: 'DatePlayed' },
  { title: t('parentalRating'), value: 'OfficialRating' },
  { title: t('playCount'), value: 'PlayCount' },
  { title: t('runtime'), value: 'Runtime' }
]);

const current = computed(() => model.value[0] ?? items.value[0]?.value);

const sortingLabel = computed(() =>
  t('sortByType', {
    type:
      model.value.length === 0
        ? items.value[0].title
        : items.value.find(x => x.value === model.value[0])?.title
  })
);
</script>
