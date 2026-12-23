const CACHE_NAME = 'undercover-v2';

const ASSETS = [
    './',
    './index.html'
];

// Installation
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(ASSETS))
            .then(() => self.skipWaiting())
    );
});

// Activation
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then(keys =>
            Promise.all(
                keys
                    .filter(key => key.startsWith('undercover-') && key !== CACHE_NAME)
                    .map(key => caches.delete(key))
            )
        ).then(() => self.clients.claim())
    );
});

// Gestion des requêtes
self.addEventListener('fetch', (event) => {

    if (event.request.method !== 'GET') return;

    const url = new URL(event.request.url);

    // Toujours récupérer le manifest sur le réseau
    if (url.pathname.endsWith('/manifest.json')) {
        event.respondWith(fetch(event.request));
        return;
    }

    // Navigation : réseau en priorité, cache en secours
    if (event.request.mode === 'navigate') {
        event.respondWith(
            fetch(event.request)
                .then(response => {
                    if (response.ok) {
                        const copy = response.clone();
                        caches.open(CACHE_NAME)
                            .then(cache => cache.put(event.request, copy));
                    }
                    return response;
                })
                .catch(() => caches.match(event.request))
        );
        return;
    }

    // Autres ressources
    event.respondWith(
        caches.match(event.request)
            .then(cached => cached || fetch(event.request))
    );
});