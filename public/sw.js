// 星契灵兽 Service Worker
// 策略：
// - 安装：读取构建期生成的 ./sw-manifest.json（列出全部 hashed JS/CSS/字体/图片），缓存名 = starbond-<构建版本>
// - 激活：删除其它 starbond-* 旧缓存，clients.claim
// - 导航请求：网络优先，失败回退缓存的 index.html
// - 静态资源：缓存优先 + 后台回填更新（stale-while-revalidate）
// 纯原生 JS，相对路径部署在任意子路径均可用；所有异常内部兜底，不影响游戏运行。
// 构建时由 vite swManifestPlugin 注入构建哈希（占位符每次构建被替换，保证 sw.js 字节变化可触发更新检测）
const SW_BUILD = '__STARBOND_BUILD_HASH__';
const CACHE_PREFIX = 'starbond-';
const MAX_ENTRIES = 80;
const INDEX_URL = './index.html';
const MANIFEST_URL = './sw-manifest.json';
const FALLBACK_PRECACHE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

let installingCache = '';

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

// 找到当前版本缓存名：激活后只会剩一个 starbond-* 缓存
function activeCacheName() {
  if (installingCache) return Promise.resolve(installingCache);
  return caches
    .keys()
    .then((keys) => {
      const mine = keys.filter((k) => k.startsWith(CACHE_PREFIX));
      return mine.length ? mine[mine.length - 1] : CACHE_PREFIX + SW_BUILD;
    })
    .catch(() => CACHE_PREFIX + SW_BUILD);
}

function putInCache(req, res) {
  try {
    if (!isCacheable(res)) return Promise.resolve();
    const copy = res.clone();
    return activeCacheName()
      .then((name) => caches.open(name))
      .then((cache) => cache.put(req, copy).then(() => trimCache(cache)))
      .catch(() => undefined);
  } catch {
    return Promise.resolve();
  }
}

function readManifest() {
  return fetch(MANIFEST_URL, { cache: 'reload' })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (!data || typeof data.version !== 'string' || !Array.isArray(data.precache) || data.precache.length === 0) return null;
      return data;
    })
    .catch(() => null);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    readManifest()
      .then((manifest) => {
        const version = manifest ? manifest.version : SW_BUILD;
        const cacheName = CACHE_PREFIX + version;
        installingCache = cacheName;
        const urls = manifest ? manifest.precache : FALLBACK_PRECACHE;
        return caches
          .open(cacheName)
          .then((cache) =>
            // 逐个预缓存并各自容错：单个资源 404 不会导致整个安装失败
            Promise.all(urls.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)))
          )
          .catch(() => undefined);
      })
      .then(() => self.skipWaiting())
      .catch(() => undefined)
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        const mine = keys.filter((k) => k.startsWith(CACHE_PREFIX));
        const keep = installingCache || mine[mine.length - 1] || '';
        return Promise.all(keys.filter((k) => k !== keep).map((k) => caches.delete(k).catch(() => false)));
      })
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
            // ignoreVary：静态服务/CDN 常带 `Vary: Origin`，而预缓存请求与页面请求（module script / crossorigin）
            // 的 Origin 头不一致，严格按 Vary 匹配会全部 miss；URL 已含构建哈希，忽略 Vary 安全。
            caches
              .match(req, { ignoreVary: true })
              .catch(() => undefined)
              .then((r) => r || caches.match(INDEX_URL, { ignoreVary: true }).catch(() => undefined))
              .then((r) => r || caches.match('./', { ignoreVary: true }).catch(() => undefined))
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
        .match(req, { ignoreVary: true })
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
          return network.then((res) => res || new Response('', { status: 504, statusText: 'Offline' }));
        })
        .catch(() => fetch(req).catch(() => new Response('', { status: 504, statusText: 'Offline' })))
    );
  } catch {
    // 任何异常都不拦截请求，交由浏览器默认处理
  }
});
