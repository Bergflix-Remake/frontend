<script setup lang="ts">
import Plyr from 'plyr';
import 'plyr/dist/plyr.css';
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';

const props = defineProps<{ options?: Plyr.Options }>();
const host = ref<HTMLDivElement>();
const player = shallowRef<Plyr>();

function destroyAfterReady(instance: Plyr) {
  const embed: { destroy?: () => void } | undefined = instance.embed;
  if (
    instance.provider !== 'youtube' ||
    instance.elements.container?.isConnected ||
    typeof embed?.destroy !== 'function'
  ) {
    instance.destroy();
    return;
  }

  // Let Plyr finish its own cleanup if the detached iframe is already gone.
  const destroyEmbed = embed.destroy;
  embed.destroy = () => {
    try {
      destroyEmbed.call(embed);
    } catch (error) {
      if (
        !(error instanceof Error) ||
        error.message !== 'The YouTube player is not attached to the DOM.'
      ) {
        throw error;
      }
    }
  };
  try {
    instance.destroy();
  } finally {
    embed.destroy = destroyEmbed;
  }
}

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
    instance.once('ready', () => destroyAfterReady(instance));
  }
});

defineExpose({ player });
</script>

<template>
  <div ref="host">
    <slot />
  </div>
</template>
