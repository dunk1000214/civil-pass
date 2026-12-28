import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';

declare global {
  interface Window {
    __WB_MANIFEST: Array<{ url: string; revision: string | null } | string>;
  }
}

interface SWWindowClient {
  url: string;
  focus(): Promise<SWWindowClient>;
}

interface SWGlobal {
  skipWaiting(): Promise<void>;
  registration: ServiceWorkerRegistration;
  clients: {
    matchAll(options?: { type?: string; includeUncontrolled?: boolean }): Promise<SWWindowClient[]>;
    openWindow(url: string): Promise<SWWindowClient | null>;
  };
  addEventListener(type: string, listener: (event: any) => void): void;
}

const sw = self as unknown as SWGlobal;

sw.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

sw.addEventListener('push', (event: any) => {
  let payload: { title?: string; body?: string; url?: string; tag?: string } = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : '' };
  }

  const title = payload.title || '🔥 技師破關・30 秒保連勝';
  const body =
    payload.body || '今天還沒餵養成夥伴 1 題喔！花 30 秒刷張熱身卡就能保住火苗！';
  const targetUrl = payload.url || '/';

  event.waitUntil(
    sw.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: payload.tag || 'civilpass-daily-nudge',
      data: { url: targetUrl }
    })
  );
});

sw.addEventListener('notificationclick', (event: any) => {
  event.notification.close();
  const targetUrl: string = event.notification?.data?.url || '/';

  event.waitUntil(
    sw.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin)) {
            return client.focus();
          }
        }
        return sw.clients.openWindow(targetUrl);
      })
  );
});
