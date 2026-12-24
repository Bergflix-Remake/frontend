<script setup lang="ts">
import Plyr from 'plyr';
import 'plyr/dist/plyr.css';
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';

const props = defineProps<{ options?: Plyr.Options }>();
const host = ref<HTMLDivElement>();
const player = shallowRef<Plyr>();

onMounted(() => {
  const media = host.value?.firstElementChild;
  if (media instanceof HTMLElement) {
    player.value = new Plyr(media, props.options);
  }
});

onBeforeUnmount(() => {
  const instance = player.value;
  if (!instance) return;

  if ('ready' in instance && instance.ready) {
    instance.destroy();
  } else {
    // Plyr's destroy is a no-op until an embed is ready.
    instance.once('ready', () => instance.destroy());
  }
});

defineExpose({ player });
</script>

<template>
  <div ref="host">
    <slot />
  </div>
</template>
