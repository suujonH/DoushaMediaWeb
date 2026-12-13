<template>
  <AppBarButtonLayout v-if="auth.currentUser.value">
    <template #icon>
      <UserImage
        :size="40"
        rounded />
      <VMenu location="bottom">
        <VList
          class="uno-min-w-50"
          density="compact">
          <VListItem>
            <template #prepend>
              <UserImage
                :size="40"
                rounded />
            </template>
            <template #title>
              <VListItemTitle class="uno-text-base uno-tracking-wide uno-font-normal uno-transform-none">
                {{ auth.currentUser.value.Name }}
              </VListItemTitle>
            </template>
          </VListItem>
          <VDivider class="uno-my-2" />
          <VListItem
            v-for="(item, index) in menuItems"
            :key="`bottomMenuItems-${index}`"
            :title="item.title"
            @click="item.action">
            <template #prepend>
              <JIcon
                :class="item.icon"
                class="uno-w-10" />
            </template>
          </VListItem>
        </VList>
      </VMenu>
    </template>
    <template #tooltip>
      {{ auth.currentUser.value.Name }}
    </template>
  </AppBarButtonLayout>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useTranslation } from 'i18next-vue';
import { useRouter } from 'vue-router';
import { remote } from '#/plugins/remote/index.ts';

interface MenuItem {
  title: string;
  icon: string;
  action: () => void;
}

const router = useRouter();
const auth = remote.auth;
const { t } = useTranslation();

const menuItems = computed<MenuItem[]>(() => [
  {
    title: t('settings'),
    icon: 'i-mdi:cog',
    action: (): void => {
      void router.push('/settings');
    }
  },
  {
    title: t('logout'),
    icon: 'i-mdi:logout',
    action: (): void => {
      void auth.logoutCurrentUser();
    }
  }
]);
</script>
