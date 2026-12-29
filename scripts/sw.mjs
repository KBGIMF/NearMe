import { readdir, writeFile } from "node:fs/promises";
const assets = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./pin.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./places.webp",
  "./lake.svg",
  "./example.png",
  ...(await readdir("dist/assets")).map((a) => "./assets/" + a),
];
await writeFile(
  "dist/sw.js",
  `
const prefix='nearme:'+self.registration.scope+':'
const key=prefix+'${Date.now()}'
const urls=${JSON.stringify(assets)}.map(p=>new URL(p,self.registration.scope).href)
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(urls)))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==key).map(k=>caches.delete(k)))).then(()=>clients.claim()))
self.onfetch=e=>{
 const r=e.request, url=r.url
 if(r.method!=='GET'||(!urls.includes(url)&&!url.startsWith(self.registration.scope+'ocr/')))return
 e.respondWith(caches.open(key).then(async c=>{
  const hit=await c.match(r,{ignoreVary:true})
  if(hit)return hit
  const res=await fetch(r)
  if(res.ok)await c.put(r,res.clone())
  return res
 }))
}`,
);
