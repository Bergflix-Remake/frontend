<template>
  <div>
    <div class="w-full aspect-video">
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
    </div>
    <div v-if="skipAction" class="px-3 py-2">
      <button
        class="rounded-lg bg-primary-500 px-3 py-2"
        type="button"
        @click="skipSegment"
      >
        {{
          skipAction === 'intro' ? 'Intro überspringen' : 'Abspann überspringen'
        }}
        <PlayIcon class="w-5 h-5 inline" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { PlayIcon } from '@heroicons/vue/solid';
import { getWatchTime, setWatchTime, removeWatchTime } from '@/util/watchTime';
import { loadYouTubeApi, type YouTubePlayer } from '@/util/youtube';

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
const iframe = ref<HTMLIFrameElement | null>(null);
let playbackFinished = false;
let introSkipped = false;
let player: YouTubePlayer | undefined;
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
  skipAction.value = null;
  removeWatchTime(props.pageId);
  emit('finished');
};

function readSkipAction(time: number, duration: number) {
  const { introStart, introEnd, outroStart } = props;
  if (!Number.isFinite(time) || time < 0 || time >= duration) return null;

  const validOutro =
    typeof outroStart === 'number' && outroStart > 0 && outroStart < duration;
  if (validOutro && time >= outroStart) return 'outro';

  if (
    typeof introStart === 'number' &&
    typeof introEnd === 'number' &&
    introStart >= 0 &&
    introEnd > introStart &&
    introEnd < duration &&
    (!validOutro || introEnd <= outroStart) &&
    time >= introStart &&
    time < introEnd
  ) {
    return 'intro';
  }
  return null;
}

function skipSegment() {
  if (!player || playbackFinished || !skipAction.value) return;

  // The iframe may have advanced since the button was shown.
  const action = readSkipAction(player.getCurrentTime(), player.getDuration());
  if (action !== skipAction.value) return;
  if (action === 'outro') {
    finishPlayback();
  } else if (props.introEnd != null) {
    introSkipped = true;
    skipAction.value = null;
    player.seekTo(props.introEnd, true);
  }
}

// YouTube must destroy its player before Vue removes the iframe.
watch(embedUrl, () => disposePlayer?.());
onBeforeUnmount(() => disposePlayer?.());

watch(
  iframe,
  (element, _, onCleanup) => {
    skipAction.value = null;
    if (!element) return;
    playbackFinished = false;
    introSkipped = false;

    const pageId = props.pageId;
    let active = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    const dispose = () => {
      if (!active) return;
      active = false;
      disposePlayer = undefined;
      clearInterval(timer);
      const currentPlayer = player;
      player = undefined;
      currentPlayer?.destroy();
    };
    disposePlayer = dispose;
    onCleanup(dispose);

    loadYouTubeApi()
      .then(({ Player, PlayerState }) => {
        if (!active) return;
        let state: number | undefined;
        let savedTime: number | undefined;

        const syncPlayback = (target: YouTubePlayer) => {
          if (!active || playbackFinished) return;
          const time = target.getCurrentTime();
          const duration = target.getDuration();
          if (
            !Number.isFinite(time) ||
            !Number.isFinite(duration) ||
            duration <= 0
          )
            return;

          const action = readSkipAction(time, duration);
          if (action !== 'intro') introSkipped = false;
          skipAction.value = introSkipped ? null : action;

          if (
            state === PlayerState.PLAYING &&
            props.autoSkip &&
            skipAction.value
          ) {
            skipSegment();
            return;
          }

          if (
            !introSkipped &&
            time >= 0 &&
            time < duration &&
            time !== savedTime &&
            (state === PlayerState.PLAYING || state === PlayerState.PAUSED)
          ) {
            setWatchTime(pageId, time, duration);
            savedTime = time;
          }
        };

        player = new Player(element, {
          events: {
            onReady: ({ target }) => {
              if (!active || playbackFinished) return;
              syncPlayback(target);
              timer = setInterval(() => syncPlayback(target), 1000);
            },
            onStateChange: ({ target, data }) => {
              if (!active || playbackFinished) return;
              state = data;
              if (data === PlayerState.ENDED) {
                clearInterval(timer);
                finishPlayback();
              } else {
                syncPlayback(target);
              }
            },
          },
        });
      })
      .catch(() => {
        // The iframe's native controls still work without the tracking API.
      });
  },
  { flush: 'post' },
);
</script>
