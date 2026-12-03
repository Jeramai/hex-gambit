const sw = self as unknown as ServiceWorkerGlobalScope

const VERSION = '__VERSION__'
const PRECACHE = '__PRECACHE__' as unknown as readonly string[]
const CACHE = `hex-gambit-${VERSION}`
const SHELL = './'

sw.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([SHELL, ...PRECACHE]))
      .then(() => sw.skipWaiting()),
  )
})

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => sw.clients.claim()),
  )
})

const fromNetwork = async (request: Request): Promise<Response> => {
  try {
    const response = await fetch(request)
    if (response.ok) {
      const cache = await caches.open(CACHE)
      await cache.put(SHELL, response.clone())
    }
    return response
  } catch {
    return (await caches.match(SHELL)) ?? Response.error()
  }
}

const fromCache = async (request: Request): Promise<Response> => {
  const hit = await caches.match(request, { ignoreVary: true })
  if (hit) return hit
  const response = await fetch(request)
  if (response.ok) {
    const cache = await caches.open(CACHE)
    await cache.put(request, response.clone())
  }
  return response
}

sw.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== sw.location.origin) return
  event.respondWith(request.mode === 'navigate' ? fromNetwork(request) : fromCache(request))
})

sw.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    sw.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows[0]
      return open ? open.focus() : sw.clients.openWindow(SHELL)
    }),
  )
})
