<template>
  <div v-if="seasons.length > 1" class="mb-3 flex items-center gap-2">
    <label :for="seasonSelectId">Staffel</label>
    <select
      :id="seasonSelectId"
      v-model="selectedSeason"
      class="rounded-md bg-clean-dark-800 px-2 py-1 text-white"
    >
      <option v-for="season in seasons" :key="season ?? 0" :value="season">
        {{ season === null ? 'Ohne Staffel' : `Staffel ${season}` }}
      </option>
    </select>
  </div>
  <div class="flex flex-col" :class="listClass">
    <PlaylistEntry
      v-for="video in visibleVideos"
      :id="video.documentId"
      :key="video.documentId"
      :episode="video.episode || undefined"
      :thumbnail="api(video.thumbnail?.url)"
      :title="video.title"
      :playing="video.documentId === playing?.documentId"
    />
  </div>
</template>

<script setup lang="ts">
import type { Serie, Video } from '@/models/types';
import { api } from '@/util/paths';
import { seasonOf } from '@/util/series';
import { computed, ref, useId, watch } from 'vue';
import PlaylistEntry from './PlaylistEntry.vue';

const props = defineProps<{
  series?: Serie | null;
  playing?: Video | null;
  listClass?: string;
}>();

const seasonSelectId = useId();
const videosBySeason = computed(() => {
  const groups = new Map<number | null, Video[]>();
  for (const video of props.series?.videos || []) {
    const season = seasonOf(video);
    const group = groups.get(season);
    if (group) group.push(video);
    else groups.set(season, [video]);
  }
  return groups;
});

const seasons = computed(() =>
  [...videosBySeason.value.keys()].sort(
    (first, second) => (first ?? Infinity) - (second ?? Infinity),
  ),
);
const defaultSeason = computed(() => {
  const playingSeason = props.playing ? seasonOf(props.playing) : null;
  return props.playing && videosBySeason.value.has(playingSeason)
    ? playingSeason
    : (seasons.value[0] ?? null);
});
const chosenSeason = ref<number | null | undefined>();
const selectedSeason = computed({
  get: () => {
    const season = chosenSeason.value;
    return season !== undefined && videosBySeason.value.has(season)
      ? season
      : defaultSeason.value;
  },
  set: (season) => {
    chosenSeason.value = season;
  },
});

watch([() => props.series?.documentId, () => props.playing?.documentId], () => {
  chosenSeason.value = undefined;
});

const visibleVideos = computed(() => {
  const season = selectedSeason.value;
  const videos = videosBySeason.value.get(season) || [];
  return season === null
    ? videos
    : [...videos].sort(
        (first, second) =>
          (first.episode ?? Infinity) - (second.episode ?? Infinity),
      );
});
</script>
