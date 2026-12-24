<template>
  <div class="watch-player w-full h-full relative">
    <vue-plyr ref="player" :options="options">
      <div data-plyr-provider="youtube" :data-plyr-embed-id="vid" />
    </vue-plyr>
    <button
      v-if="skipAction"
      type="button"
      class="absolute z-20 bottom-16 right-5 p-2 rounded-lg skip-button"
      @click="skipSegment"
    >
      {{
        skipAction === 'intro' ? 'Intro überspringen' : 'Abspann überspringen'
      }}
      <PlayIcon class="w-5 h-5 inline" aria-hidden="true" />
    </button>
  </div>
</template>
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { PlayIcon } from '@heroicons/vue/solid';
import { getWatchTime, setWatchTime, removeWatchTime } from '@/util/watchTime';

const props = defineProps<{
  vid: string;
  pageId: number;
  introStart?: number | null;
  introEnd?: number | null;
  outroStart?: number | null;
  autoSkip: boolean;
}>();

const emit = defineEmits(['finished']);
const skipAction = ref<'intro' | 'outro' | null>(null);
const player = ref();
const options = { fullscreen: { container: '.watch-player' } };
let finished = false;
let introSkipped = false;

const readSkipAction = () => {
  const { currentTime, duration } = player.value.player;
  const { introStart, introEnd, outroStart } = props;

  if (
    finished ||
    !Number.isFinite(currentTime) ||
    !Number.isFinite(duration) ||
    currentTime >= duration
  ) {
    return null;
  }

  const validOutro =
    typeof outroStart === 'number' && outroStart > 0 && outroStart < duration;

  if (validOutro && currentTime >= outroStart) return 'outro';

  if (
    typeof introStart === 'number' &&
    typeof introEnd === 'number' &&
    introStart >= 0 &&
    introEnd > introStart &&
    introEnd < duration &&
    (!validOutro || introEnd <= outroStart) &&
    currentTime >= introStart &&
    currentTime < introEnd
  ) {
    return 'intro';
  }

  return null;
};

function finishPlayback() {
  if (finished) return;
  finished = true;
  skipAction.value = null;
  removeWatchTime(props.pageId);
  emit('finished');
}

function skipSegment() {
  const playback = player.value.player;
  if (playback.seeking || !skipAction.value) return;

  if (skipAction.value === 'outro') {
    finishPlayback();
  } else if (props.introEnd != null) {
    introSkipped = true;
    skipAction.value = null;
    playback.currentTime = props.introEnd;
  }
}

const updateSkipAction = () => {
  const action = readSkipAction();
  if (action !== 'intro') introSkipped = false;
  skipAction.value = introSkipped ? null : action;
};

const updatePlayback = () => {
  const playback = player.value.player;
  if (!playback.ready || playback.seeking || finished) return;

  updateSkipAction();
  if (props.autoSkip && playback.playing && skipAction.value) {
    skipSegment();
  } else {
    setWatchTime(props.pageId, playback.currentTime, playback.duration);
  }
};

const restorePlayback = () => {
  const savedTime = getWatchTime(props.pageId)?.watchTime;
  if (savedTime) player.value.player.currentTime = savedTime;
  updateSkipAction();
};

onMounted(() => {
  const playback = player.value.player;
  playback.on('ready', restorePlayback);
  playback.on('seeked', updateSkipAction);
  playback.on('timeupdate', updatePlayback);
  playback.on('ended', finishPlayback);
});

onBeforeUnmount(() => {
  const playback = player.value.player;
  playback.off('ready', restorePlayback);
  playback.off('seeked', updateSkipAction);
  playback.off('timeupdate', updatePlayback);
  playback.off('ended', finishPlayback);
});
</script>

<style scoped>
@reference "@/index.css";

.watch-player:fullscreen {
  background: black;
}

.watch-player:fullscreen :deep(.plyr),
.watch-player:fullscreen :deep(.plyr__video-wrapper) {
  height: 100%;
}

.watch-player:fullscreen :deep(.plyr__video-wrapper) {
  position: static;
}

/* .skip-button fills up with color from left to right on hover */
.skip-button {
  @apply bg-linear-to-l from-primary-500 via-black to-black;
  background-size: 200% 100%;
  background-position: left bottom;
  transition: all 0.5s;
}
.skip-button:hover {
  background-position: right bottom;
}
</style>
