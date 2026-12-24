<template>
  <section
    v-if="featured && !isInvisible"
    ref="hero"
    class="fixed flex w-full h-[90vh] min-h-[95vh] mb-20 bg-center bg-no-repeat bg-cover bg-clean-dark-500 top-0 left-0"
    :style="{
      backgroundImage: `url(${api(featured.background_image?.url)})`,
      opacity: opacity / 100,
      filter: `blur(${5 - opacity / 20}px)`,
    }"
  >
    <div class="absolute inset-0 pointer-events-none hero-vignette"></div>
    <div
      class="z-10 flex flex-col justify-center w-full h-[80vh] px-6 py-4 lg:w-1/2 lg:h-full lg:p-10"
    >
      <Info
        :title="featured.title"
        :title_image="featured.title_image?.url"
        :year="new Date(featured.year).getFullYear()"
        :age="featured.age"
        :episodes="featured.series?.videos?.length || 1"
        :genre="featured.genre"
        :description="featured.description || ''"
        :buttons="[
          {
            text: 'Jetzt ansehen',
            to: '/watch/' + (featured.documentId || featured.id),
            icon: PlayIcon,
          },
        ]"
        class="hero-info max-w-md"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useStrapi } from '@/main';
import { Featured, Video } from '@/models/types';
import Info from '../../molecules/Info/Info.vue';
import { PlayIcon } from '@heroicons/vue/outline';
import { api } from '@/util/paths';

const opacity = ref(100);
const isInvisible = computed(() => opacity.value <= 0);

const item = useStrapi<Featured>([
  'featured',
  {
    populate: {
      video: {
        populate: {
          background_image: true,
          title_image: true,
          series: { populate: { videos: true } },
        },
      },
    },
  },
]);

const featured = computed<Video | null>(() => item.data?.video || null);

const hero = ref<HTMLElement>();
const scrollHeight = hero.value?.offsetHeight || 100;

const onScroll = () => {
  const scroll = window.scrollY;
  opacity.value = 100 - (scroll / scrollHeight) * 20;
  if (opacity.value < 0) opacity.value = 0;
};

onMounted(() => window.addEventListener('scroll', onScroll));
onUnmounted(() => window.removeEventListener('scroll', onScroll));
</script>

<style scoped>
.hero-vignette {
  background: linear-gradient(
    to bottom,
    rgb(0 0 0 / 35%),
    rgb(0 0 0 / 78%) 25% 72%,
    rgb(0 0 0 / 88%) 90%,
    #000
  );
}

@media (width < 64rem) {
  .hero-info > :deep(h1) {
    font-size: 2rem;
    line-height: 1.1;
    overflow-wrap: anywhere;
  }

  .hero-info > :deep(img) {
    max-height: 18vh;
    object-fit: contain;
    object-position: left;
  }

  .hero-info > :deep(.info-description) {
    max-height: 40vh;
    overflow-y: auto;
    font-size: 0.875rem;
    line-height: 1.25rem;
  }
}

@media (width >= 64rem) {
  .hero-vignette {
    background:
      linear-gradient(to top, #000, transparent 30%),
      linear-gradient(
        to right,
        rgb(0 0 0 / 84%),
        rgb(0 0 0 / 74%) min(48%, 32rem),
        transparent 85%
      );
  }
}
</style>
