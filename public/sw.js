// 星契灵兽 Service Worker
// 策略：预缓存应用壳 + 导航网络优先 + 静态资源缓存优先并在后台更新（stale-while-revalidate）
// 纯原生 JS，无构建依赖，相对路径部署在任意子路径均可用；所有异常内部兜底，不影响游戏运行。
const CACHE = 'starbond-v2';
const MAX_ENTRIES = 80;
const INDEX_URL = './index.html';
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
];

// 仅缓存同源成功响应，避免把错误页/跨域 opaque 响应写入缓存
function isCacheable(res) {
  return Boolean(res && res.ok && res.type === 'basic');
}

// 限制运行时缓存条目数，超出后按插入顺序删除最旧条目
function trimCache(cache) {
  return cache
    .keys()
    .then((keys) => {
      if (keys.length <= MAX_ENTRIES) return;
      const excess = keys.slice(0, keys.length - MAX_ENTRIES);
      return Promise.all(excess.map((k) => cache.delete(k).catch(() => false)));
    })
    .catch(() => undefined);
}

function putInCache(req, res) {
  try {
    if (!isCacheable(res)) return Promise.resolve();
    const copy = res.clone();
    return caches
      .open(CACHE)
      .then((cache) => cache.put(req, copy).then(() => trimCache(cache)))
      .catch(() => undefined);
  } catch {
    return Promise.resolve();
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  // 逐个预缓存并各自容错：单个资源 404 不会导致整个安装失败
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        Promise.all(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
          )
        )
      )
      .catch(() => undefined)
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k).catch(() => false)))
      )
      .then(() => self.clients.claim())
      .catch(() => undefined)
  );
});

self.addEventListener('fetch', (event) => {
  try {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (url.pathname.indexOf('/api/') !== -1) return;

    // 页面导航：网络优先，失败回退缓存的 index.html
    if (req.mode === 'navigate') {
      event.respondWith(
        fetch(req)
          .then((res) => {
            putInCache(req, res);
            return res;
          })
          .catch(() =>
            caches
              .match(req)
              .catch(() => undefined)
              .then((r) => r || caches.match(INDEX_URL).catch(() => undefined))
              .then((r) => r || caches.match('./').catch(() => undefined))
              .catch(() => undefined)
              .then(
                (r) =>
                  r ||
                  new Response('离线中，请稍后重试', {
                    status: 503,
                    statusText: 'Offline',
                    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
                  })
              )
          )
      );
      return;
    }

    // 静态资源：缓存优先 + 后台回填更新（stale-while-revalidate）
    event.respondWith(
      caches
        .match(req)
        .then((cached) => {
          const network = fetch(req)
            .then((res) => {
              putInCache(req, res);
              return res;
            })
            .catch(() => undefined);
          if (cached) {
            // 后台静默更新，不阻塞当前响应
            network.catch(() => undefined);
            return cached;
          }
          return network.then(
            (res) =>
              res ||
              new Response('', { status: 504, statusText: 'Offline' })
          );
        })
        .catch(() =>
          fetch(req).catch(() => new Response('', { status: 504, statusText: 'Offline' }))
        )
    );
  } catch {
    // 任何异常都不拦截请求，交由浏览器默认处理
  }
});
