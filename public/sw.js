const SHELL_CACHE = 'pds-shell-v1'
const ASSET_CACHE = 'pds-assets-v1'

const APP_FILES = [
    '/',
    '/manifest.webmanifest',
    '/favicon.svg',
]

// Install: cache the basic app shell
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(SHELL_CACHE)
            .then((cache) => cache.addAll(APP_FILES))
            .then(() => self.skipWaiting())
    )
})

// Activate: remove only older PDS caches
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter(
                            (key) =>
                                key.startsWith('pds-') &&
                                key !== SHELL_CACHE &&
                                key !== ASSET_CACHE
                        )
                        .map((key) => caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    )
})

self.addEventListener('fetch', (event) => {
    const request = event.request
    const url = new URL(request.url)

    // Never cache API, authentication, admin, or Socket.IO requests
    if (
        request.method !== 'GET' ||
        url.origin !== self.location.origin ||
        url.pathname === '/api' ||
        url.pathname.startsWith('/api/')
    ) {
        return
    }

    // Navigation: try network first, then cached app shell
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request)
                .then((response) => {
                    if (response.ok) {
                        const copy = response.clone()
                        caches.open(SHELL_CACHE)
                            .then((cache) => cache.put('/', copy))
                    }
                    return response
                })
                .catch(async () => {
                    const cachedPage = await caches.match('/')
                    return cachedPage || new Response(
                        '<h1>You are offline</h1><p>Please check your internet connection and try again.</p>',
                        {
                            headers: { 'Content-Type': 'text/html; charset=utf-8' },
                        }
                    )
                })
        )
        return
    }

    // Cache static files only
    const isStaticAsset =
        url.pathname.startsWith('/assets/') ||
        /\.(js|css|woff2?|ttf|otf|png|jpe?g|webp|svg|ico)$/i.test(url.pathname)

    if (isStaticAsset) {
        event.respondWith(
            caches.open(ASSET_CACHE).then(async (cache) => {
                const cachedFile = await cache.match(request)

                if (cachedFile) return cachedFile

                try {
                    const response = await fetch(request)

                    if (response.ok && response.type === 'basic') {
                        await cache.put(request, response.clone())
                    }

                    return response
                } catch {
                    return new Response('You are offline.', {
                        status: 503,
                        statusText: 'Offline',
                    })
                }
            })
        )
    }
})