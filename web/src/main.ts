import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { VueQueryPlugin } from '@tanstack/vue-query';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import ConfirmationService from 'primevue/confirmationservice';
import DialogService from 'primevue/dialogservice';
import Tooltip from 'primevue/tooltip';

import App from './App.vue';
import router from './router';

import 'primeicons/primeicons.css';
import 'primevue/resources/themes/aura-light-blue/theme.css';
import 'primevue/resources/primevue.css';
import './styles/main.css';

const app = createApp(App);

app.use(createPinia());
app.use(router);
app.use(VueQueryPlugin);
app.use(ToastService);
app.use(ConfirmationService);
app.use(DialogService);

app.use(PrimeVue, {
  ripple: true,
  inputStyle: 'filled',
});

app.directive('tooltip', Tooltip);

app.mount('#app');
