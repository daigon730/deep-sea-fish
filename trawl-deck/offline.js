/* global self, caches, URL, Request, fetch */
const scope=self.registration.scope
const prefix='trawl-deck:'+scope+':'
const revision="73b7adac79c40f00"
const files=["art/departure.jpg","art/takaebi-example.png","audio/CREDITS.txt","audio/gull.ogg","audio/music.m4a","audio/tide.m4a","index.html","js/app.js","js/basket-outline.js","js/glove.js","js/icons.js","js/immersive.js","js/lesson.js","js/seascape.js","js/section.js","js/shrimp-ruler.js","js/soundscape.js","js/specimens.js","js/struggle.js","js/world.js","models/akakasago.glb","models/catch-lod.glb","models/kihoubou.glb","models/sumikuiuo.glb","models/takaebi.glb","style.css","vendor/LICENSE","vendor/addons/loaders/GLTFLoader.js","vendor/addons/utils/BufferGeometryUtils.js","vendor/addons/utils/SkeletonUtils.js","vendor/three.module.js"]
const assets=new Set(files.map(file=>new URL(file,scope).href))
const cacheName=prefix+revision

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName)
    // addAll is atomic. An interrupted install leaves the previous release active.
    await cache.addAll(Array.from(assets,url=>new Request(url,{cache:'reload'})))
    await self.skipWaiting()
  })())
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    await self.clients.claim()
    for(const name of await caches.keys())if(name.startsWith(prefix) && name!==cacheName)await caches.delete(name)
  })())
})
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return
  const url=new URL(event.request.url)
  if(event.request.mode==='navigate'){
    url.search=''
    if(url.href===scope)url.pathname+='index.html'
  }
  if(!assets.has(url.href))return
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName)
    const hit=await cache.match(url.href)
    if(hit)return hit
    const response=await fetch(event.request)
    if(response.ok && response.status===200)await cache.put(url.href,response.clone())
    return response
  })())
})
