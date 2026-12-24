import { createApp } from 'vue';
import App from './App.vue';
import './assets/font.css';
import './index.css';
import { router } from './router';
import { store } from './store';
import { VueQueryPlugin } from 'vue-query';
import './three-dots.css';
import VueLazyLoad from 'vue3-lazyload';
import InstantSearch from 'vue-instantsearch/vue3/es';
import vueConfetti from 'vue-confetti';

const app = createApp(App);

// Vue Plugins //
app.use(router);
app.use(store);
app.use(InstantSearch);
app.use(VueQueryPlugin);
app.use(vueConfetti);
app.use(VueLazyLoad, {
  // options...
});

// Strapi Query Export //
export * from './util/api';

app.mount('#app');
