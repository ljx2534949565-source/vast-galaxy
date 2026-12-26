import { createApp as createClientApp, createSSRApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import MusicOrb from './components/MusicOrb.vue';
import AiAgentOrb from './components/AiAgentOrb.vue';

function mountGlobalMusicOrb(pinia) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__globalMusicOrbMounted) return;

  const doMount = () => {
    if (window.__globalMusicOrbMounted || !document.body) return;
    window.__globalMusicOrbMounted = true;
    let host = document.getElementById('global-music-orb-root');
    if (!host) {
      host = document.createElement('div');
      host.id = 'global-music-orb-root';
      document.body.appendChild(host);
    }
    const orbApp = createClientApp(MusicOrb);
    orbApp.use(pinia);
    orbApp.mount(host);
  };

  if (document.body) {
    doMount();
  } else {
    document.addEventListener('DOMContentLoaded', doMount, { once: true });
  }
}

function mountGlobalAiOrb(pinia) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__globalAiOrbMounted) return;

  const doMount = () => {
    if (window.__globalAiOrbMounted || !document.body) return;
    window.__globalAiOrbMounted = true;
    let host = document.getElementById('global-ai-orb-root');
    if (!host) {
      host = document.createElement('div');
      host.id = 'global-ai-orb-root';
      document.body.appendChild(host);
    }
    const orbApp = createClientApp(AiAgentOrb);
    orbApp.use(pinia);
    orbApp.mount(host);
  };

  if (document.body) {
    doMount();
  } else {
    document.addEventListener('DOMContentLoaded', doMount, { once: true });
  }
}

export function createApp() {
  const app = createSSRApp(App);
  const pinia = createPinia();
  app.use(pinia);
  mountGlobalMusicOrb(pinia);
  mountGlobalAiOrb(pinia);
  return { app };
}
