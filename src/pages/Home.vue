<route lang="yaml">
name: home
</route>
<template>
  <Hero />
  <div class="home-container flex flex-col w-full h-full">
    <section class="px-10">
      <ScrollableRow title="Filme">
        <Poster v-if="videos.isLoading" loading />
        <Poster
          v-for="movie in videos.data"
          v-else-if="videos.isSuccess"
          :key="movie.id"
          :src="movie.thumbnail?.url"
          :alt="movie.title"
          :original="movie.original || false"
          @click="
            () =>
              $router.push({
                name: 'watch',
                params: { id: movie.documentId },
              })
          "
        />
        <Poster v-if="videos.isError" error />
      </ScrollableRow>
    </section>
    <section class="px-10">
      <ScrollableRow title="Serien">
        <Poster v-if="series.isLoading" loading />
        <Poster
          v-for="serie in series.data"
          v-else-if="series.isSuccess"
          :key="serie.id"
          :src="serie.thumbnail?.url"
          :alt="serie.title"
          :original="serie.original || false"
          @click="
            () =>
              $router.push({
                name: 'details',
                params: { id: serie.documentId },
              })
          "
        />
        <Poster v-if="series.isError" error />
      </ScrollableRow>
    </section>
    <CollectionOrderEditor
      v-if="strapi.token"
      :key="strapi.token"
      @order-changed="refreshCollections"
    />
    <section
      v-for="collection in collections"
      :key="collection.documentId"
      class="px-10"
    >
      <ScrollableRow
        :title-image="api(collection.title_image?.url)"
        :title="collection.title"
      >
        <Poster
          v-for="movie in movieEntries(collection)"
          :key="movie.id"
          :src="movie.video?.thumbnail?.url"
          :alt="movie.video?.title"
          :original="movie.video?.original || false"
          @click="
            () =>
              $router.push({
                name: 'watch',
                params: { id: movie.video?.documentId },
              })
          "
        />
        <Poster
          v-for="serie in serieEntries(collection)"
          :key="serie.id"
          :src="serie.serie?.thumbnail?.url"
          :alt="serie.serie?.title"
          :original="serie.serie?.original || false"
          @click="
            () =>
              $router.push({
                name: 'details',
                params: { id: serie.serie?.documentId },
              })
          "
        />
      </ScrollableRow>
    </section>
    <p v-if="collectionsError" class="px-10" role="status">
      Die Sammlungen konnten nicht geladen werden.
    </p>
  </div>
</template>

<script setup lang="ts">
import Hero from '@organisms/Hero/Hero.vue';
import ScrollableRow from '@molecules/ScrollableRow.vue';
import Poster from '@molecules/Poster.vue';
import CollectionOrderEditor from '@/components/CollectionOrderEditor.vue';
import { strapi, useStrapi } from '@/util/api';
import { useQuery, useQueryClient } from 'vue-query';
import {
  Collection,
  CollectionEntry,
  ComponentCollectionSerie,
  ComponentCollectionVideo,
  Serie,
  Video,
} from '@/models/types';
import { api } from '@/util/paths';

const videos = useStrapi<Video[]>([
  'videos',
  {
    populate: {
      thumbnail: true,
      series: true,
    },
    sort: 'year:desc',
    filters: {
      series: {
        title: {
          $null: true,
        },
      },
    },
  },
]);

const series = useStrapi<Serie[]>([
  'series',
  {
    populate: {
      thumbnail: true,
    },
    sort: 'year:desc',
  },
]);

const collectionParams = {
  sort: ['position:asc', 'id:asc'],
  populate: {
    entries: {
      on: {
        'collection.video': {
          populate: {
            video: {
              populate: { thumbnail: true, series: true },
            },
          },
        },
        'collection.serie': {
          populate: {
            serie: {
              populate: { thumbnail: true },
            },
          },
        },
      },
    },
    title_image: true,
  },
};

const queryClient = useQueryClient();
const collectionsKey = ['home-collections'];
const {
  data: collections,
  isError: collectionsError,
  refetch: refetchCollections,
} = useQuery(collectionsKey, async () => {
  const collections: Collection[] = [];
  let pageCount = 1;
  for (let page = 1; page <= pageCount; page++) {
    const response = await strapi.find<Collection>('collections', {
      ...collectionParams,
      pagination: { page },
    });
    collections.push(...response.data);
    const pagination = response.meta.pagination;
    if ('pageCount' in pagination) pageCount = pagination.pageCount;
  }
  return collections;
});

async function refreshCollections() {
  await queryClient.cancelQueries(collectionsKey);
  await refetchCollections.value();
}

const movieEntries = (collection: Collection): ComponentCollectionVideo[] =>
  (collection.entries || []).filter(
    (entry: CollectionEntry): entry is ComponentCollectionVideo =>
      entry.__component === 'collection.video',
  );

const serieEntries = (collection: Collection): ComponentCollectionSerie[] =>
  (collection.entries || []).filter(
    (entry: CollectionEntry): entry is ComponentCollectionSerie =>
      entry.__component === 'collection.serie',
  );
</script>

<style scoped>
.gradient {
  background: rgb(0, 0, 0);
  background: radial-gradient(
    at top right,
    rgba(0, 0, 0, 0) 0%,
    rgba(0, 0, 0, 1) 70%
  );
}

.home-container {
  margin-top: 80vh;
}
</style>
