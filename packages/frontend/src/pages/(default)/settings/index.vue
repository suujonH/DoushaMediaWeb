<template>
  <VContainer>
    <VRow class="uno-pt-4">
      <VCol
        cols="12"
        offset-lg="1"
        md="5"
        lg="4"
        class="uno-py-4">
        <div
          v-if="remote.auth.currentServer.value">
          <JImg
            class="uno-h-25"
            src="/icon.svg"
            :alt="$t('jellyfinLogo')" />
          <VTable class="information uno-mb-4 uno-pb-2">
            <tbody>
              <tr>
                <td>{{ $t('server') }}</td>
                <td>{{ remote.auth.currentServer.value?.ServerName }}</td>
              </tr>
              <tr>
                <td>{{ $t('serverVersion') }}</td>
                <td>{{ remote.auth.currentServer.value?.Version }}</td>
              </tr>
              <tr>
                <td>{{ $t('vueClientVersion') }}</td>
                <CommitLink v-if="commit_hash" />
                <td v-else>
                  {{ clientVersion }}
                </td>
              </tr>
            </tbody>
          </VTable>
        </div>
        <AboutLinks v-if="!$vuetify.display.mobile" />
      </VCol>
      <VCol
        cols="12"
        md="6"
        lg="5"
        class="uno-py-4">
        <!-- User settings -->
        <VList
          lines="two"
          class="uno-mb-4 uno-overflow-y-hidden">
          <VItemGroup>
            <VListItem
              v-for="userItem in userItems"
              :key="userItem.name"
              :to="userItem.link"
              :disabled="!userItem.link">
              <template #prepend>
                <VAvatar>
                  <JIcon :class="userItem.icon" />
                </VAvatar>
              </template>
              <VListItemTitle>
                {{ userItem.name }}
              </VListItemTitle>
              <VListItemSubtitle>
                {{ userItem.description }}
              </VListItemSubtitle>
              <template #append>
                <VListItemAction>
                  <JIcon class="i-mdi:chevron-right" />
                </VListItemAction>
              </template>
            </VListItem>
          </VItemGroup>
        </VList>
        <AboutLinks v-if="$vuetify.display.mobile" />
      </VCol>
    </VRow>
  </VContainer>
</template>

<script setup lang="ts">
import { commit_hash } from 'virtual:commit';
import { computed } from 'vue';
import { useTranslation } from 'i18next-vue';
import type { RouteLocationRaw } from 'vue-router';
import { remote } from '#/plugins/remote/index.ts';
import { version as clientVersion } from '#/package.json';
import { usePageTitle } from '#/composables/page-title.ts';

const { t } = useTranslation();

interface MenuOptions {
  icon: string;
  name: string;
  description: string;
  link?: RouteLocationRaw;
}

usePageTitle(() => t('settings'));

const userItems = computed<MenuOptions[]>(() => {
  return [
    {
      icon: 'i-mdi:account',
      name: t('account'),
      description: t('accountSettingsDescription'),
      link: '/settings/account'
    },
    {
      icon: 'i-mdi:home',
      name: t('homeScreen'),
      description: t('homeScreenSettingsDescription'),
      link: '/settings/home-screen'
    },
    {
      icon: 'i-mdi:play-pause',
      name: t('playback'),
      description: t('playbackSettingsDescription'),
      link: undefined
    },
    {
      icon: 'i-mdi:disc-player',
      name: t('mediaPlayers'),
      description: t('mediaPlayersSettingsDescription'),
      link: undefined
    },
    {
      icon: 'i-mdi:subtitles',
      name: t('subtitles'),
      description: t('subtitlesSettingsDescription'),
      link: '/settings/subtitles'
    }
  ];
});
</script>

<style scoped>
.information td {
  height: 3.4em !important;
  border-bottom: 0 !important;
}
</style>
