<template>
  <div class="w-full h-full relative">
    <iframe
      v-if="vid"
      :key="embedUrl"
      ref="iframe"
      :src="embedUrl"
      class="block w-full h-full border-0"
      title="YouTube-Videoplayer"
      allow="encrypted-media; picture-in-picture"
      allowfullscreen
      referrerpolicy="strict-origin-when-cross-origin"
    />
    <button
      v-if="nextButton"
      class="absolute z-20 bottom-16 right-5 p-2 rounded-lg next-button"
      type="button"
      @click="finishPlayback"
    >
      Nächste Episode
      <PlayIcon class="w-5 h-5 inline" />
    </button>
  </div>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { PlayIcon } from '@heroicons/vue/solid';
import { getWatchTime, setWatchTime, removeWatchTime } from '@/util/watchTime';
import { loadYouTubeApi } from '@/util/youtube';

const props = defineProps<{
  vid: string;
  pageId: number;
  outroTime?: number;
}>();

const emit = defineEmits(['finished']);
const nextButton = ref(false);
const iframe = ref<HTMLIFrameElement | null>(null);
let playbackFinished = false;
let disposePlayer: (() => void) | undefined;

const embedUrl = computed(() => {
  // YouTube owns the subtitle toggle and only offers it when tracks exist.
  const params = new URLSearchParams({
    controls: '1',
    hl: 'de',
    playsinline: '1',
    rel: '0',
    enablejsapi: '1',
    origin: window.location.origin,
  });
  const start = Math.floor(getWatchTime(props.pageId)?.watchTime || 0);
  if (start > 0) params.set('start', String(start));
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(props.vid)}?${params}`;
});

const finishPlayback = () => {
  if (playbackFinished) return;
  playbackFinished = true;
  nextButton.value = false;
  removeWatchTime(props.pageId);
  emit('finished');
};

// YouTube must destroy its player before Vue removes the iframe.
watch(embedUrl, () => disposePlayer?.());
onBeforeUnmount(() => disposePlayer?.());

watch(
  iframe,
  (element, _, onCleanup) => {
    nextButton.value = false;
    if (!element) return;
    playbackFinished = false;

    const pageId = props.pageId;
    let active = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    let destroy: (() => void) | undefined;
    const dispose = () => {
      if (!active) return;
      active = false;
      disposePlayer = undefined;
      clearInterval(timer);
      destroy?.();
    };
    disposePlayer = dispose;
    onCleanup(dispose);

    loadYouTubeApi()
      .then(({ Player, PlayerState }) => {
        if (!active) return;
        const player = new Player(element, {
          events: {
            onStateChange: ({ target, data }) => {
              if (!active || playbackFinished) return;
              clearInterval(timer);
              if (data === PlayerState.ENDED) {
                finishPlayback();
                return;
              }

              const saveProgress = () => {
                if (playbackFinished) return;
                const currentTime = target.getCurrentTime();
                const duration = target.getDuration();
                if (!(duration > 0) || !Number.isFinite(currentTime)) return;
                setWatchTime(pageId, currentTime, duration);
                nextButton.value =
                  !!props.outroTime && currentTime >= props.outroTime;
              };

              if (data === PlayerState.PLAYING) {
                saveProgress();
                timer = setInterval(saveProgress, 1000);
              } else if (data === PlayerState.PAUSED) {
                saveProgress();
              }
            },
          },
        });
        destroy = () => player.destroy();
      })
      .catch(() => {
        // The iframe's native controls still work without the tracking API.
      });
  },
  { flush: 'post' },
);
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
