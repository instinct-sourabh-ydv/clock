// App-shell worker for the flip clock page.
// Network first for the page itself, so a republished build is never served from an older
// cache; the cache only answers when the phone is offline. Everything else is
// stale-while-revalidate: the copy on screen is replaced as soon as the fresh one arrives.

const VERSION = 'flip-clock-v1';
const SHELL = ['./'];

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(VERSION);
        await cache.addAll(SHELL).catch(() => {});
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key)));
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    if (request.mode === 'navigate') {
        event.respondWith((async () => {
            try {
                const fresh = await fetch(request, { cache: 'no-store' });
                if (fresh && fresh.ok) {
                    const cache = await caches.open(VERSION);
                    cache.put(request, fresh.clone()).catch(() => {});
                }
                return fresh;
            } catch {
                const cached = await caches.match(request);
                if (cached) return cached;
                const shell = await caches.match('./');
                return shell ?? Response.error();
            }
        })());
        return;
    }

    event.respondWith((async () => {
        const cache = await caches.open(VERSION);
        const cached = await cache.match(request);
        const network = fetch(request)
            .then((response) => {
                if (response && response.ok) cache.put(request, response.clone()).catch(() => {});
                return response;
            })
            .catch(() => null);
        const resolved = cached ?? (await network);
        return resolved ?? Response.error();
    })());
});
