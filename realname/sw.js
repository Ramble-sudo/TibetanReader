/* 藏汉对照逐句自测 · 离线缓存 Service Worker */
var CACHE = 'tr-realname-v1-51b552ce12-nav1';
var ASSETS = [
  'index.html',
  'config.js',
  'app_data_简体.js',
  'app_data_繁体.js',
  'audio/index.json',
  '安装与离线使用说明.html',
  'manifest.json',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png'
];
self.addEventListener('install', function(e){
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function(c){
    return Promise.all(ASSETS.map(function(u){
      return c.add(new Request(u, {cache:'reload'})).catch(function(){});
    }));
  }));
});
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.filter(function(k){return k!==CACHE}).map(function(k){return caches.delete(k)}));
  }).then(function(){return self.clients.claim()}));
});
self.addEventListener('fetch', function(e){
  var req = e.request;
  if(req.method !== 'GET') return;
  var url = new URL(req.url);
  if(url.origin !== self.location.origin) return;
  e.respondWith(caches.match(req, {ignoreSearch:true}).then(function(hit){
    if(hit) return hit;
    return fetch(req).then(function(res){
      if(res && res.ok && (url.pathname.endsWith('.opus') || url.pathname.endsWith('index.json'))){
        var copy = res.clone();
        caches.open(CACHE).then(function(c){c.put(req, copy)});
      }
      return res;
    }).catch(function(){
      return new Response('', {status:504});
    });
  }));
});
