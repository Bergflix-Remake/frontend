import { createApp, h, ref } from 'vue';
import PlyrPlayer from '../../src/components/PlyrPlayer.vue';

createApp({
  setup() {
    const mounted = ref(true);
    return () => [
      h(
        'button',
        { onClick: () => (mounted.value = false) },
        'Player schließen',
      ),
      mounted.value &&
        h(PlyrPlayer, null, {
          default: () =>
            h('div', {
              'data-plyr-provider': 'youtube',
              'data-plyr-embed-id': 'plyrFixture',
            }),
        }),
    ];
  },
}).mount('#fixture');
