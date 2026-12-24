<template>
  <div class="w-full h-full relative">
    <PlyrPlayer ref="player" :key="vid">
      <div data-plyr-provider="youtube" :data-plyr-embed-id="vid" />
    </PlyrPlayer>
    <button
      v-if="nextButton"
      class="absolute z-20 bottom-16 right-5 p-2 rounded-lg next-button"
      @click="finishPlayback()"
    >
      Nächste Episode
      <PlayIcon class="w-5 h-5 inline" />
    </button>
  </div>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue';
import { PlayIcon } from '@heroicons/vue/solid';
import PlyrPlayer from '@/components/PlyrPlayer.vue';
import { getWatchTime, setWatchTime, removeWatchTime } from '@/util/watchTime';

const props = defineProps<{
  vid: string;
  pageId: number;
  outroTime?: number;
}>();

const emit = defineEmits(['finished']);
const nextButton = ref(false);
const player = ref<InstanceType<typeof PlyrPlayer>>();
const consoleStyles =
  'background-color: blue; color: white; padding: 2px 4px; border-radius: 4px; font-weight: bold; font-family: sans-serif; margin: 10px 0;';

watch(
  () => player.value?.player,
  (playback, _, onCleanup) => {
    nextButton.value = false;
    if (!playback) return;

    const restorePlayback = () => {
      console.debug('%cPlayer', consoleStyles, 'Ready');
      playback.currentTime = getWatchTime(props.pageId)?.watchTime || 0;
    };
    const updatePlayback = () => {
      console.debug(
        '%cPlayer',
        consoleStyles,
        'Time Update:',
        Math.round((playback.currentTime + Number.EPSILON) * 100) / 100,
        'Duration:',
        playback.duration,
        'Ended:',
        playback.ended,
      );
      setWatchTime(props.pageId, playback.currentTime, playback.duration);
      nextButton.value =
        !!props.outroTime && playback.currentTime >= props.outroTime;
    };

    playback.on('ready', restorePlayback);
    playback.on('timeupdate', updatePlayback);
    playback.on('ended', finishPlayback);
    onCleanup(() => {
      playback.off('ready', restorePlayback);
      playback.off('timeupdate', updatePlayback);
      playback.off('ended', finishPlayback);
    });
  },
  { flush: 'sync' },
);

const finishPlayback = () => {
  console.debug('%cPlayer', consoleStyles, 'Playback Finished');
  removeWatchTime(props.pageId);
  // Emit the finished event
  emit('finished');
};
</script>

<style scoped>
@reference "@/index.css";

/* .next-button fills up with color from left to right on hover */
.next-button {
  @apply bg-linear-to-l from-primary-500 via-black to-black;
  background-size: 200% 100%;
  background-position: left bottom;
  transition: all 0.5s;
}
.next-button:hover {
  background-position: right bottom;
}
</style>
