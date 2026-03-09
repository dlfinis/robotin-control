import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { VueQueryPlugin } from '@tanstack/vue-query';
import PrimeVue from 'primevue/config';
import Aura from '@primeuix/themes/aura';
import ToastService from 'primevue/toastservice';
import ConfirmationService from 'primevue/confirmationservice';
import DialogService from 'primevue/dialogservice';
import Tooltip from 'primevue/tooltip';

import App from './App.vue';
import router from './router';

// PrimeIcons (still needed for icons)
import 'primeicons/primeicons.css';

// Custom styles
import './styles/main.css';

const app = createApp(App);

app.use(createPinia());
app.use(router);
app.use(VueQueryPlugin);
app.use(ToastService);
app.use(ConfirmationService);
app.use(DialogService);

app.use(PrimeVue, {
  theme: {
    preset: Aura,
    options: {
      prefix: 'p',
      darkModeSelector: '.dark-mode',
      cssLayer: false,
    },
  },
  ripple: true,
  inputStyle: 'filled',
});

app.directive('tooltip', Tooltip);

app.mount('#app');
