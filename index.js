const API="https://fantasy.premierleague.com/api/";
const ALLOW=[
 /^bootstrap-static\/?$/,
 /^fixtures\/?$/,
 /^leagues-classic\/314\/standings\/\?page_standings=\d{1,2}$/,
 /^entry\/\d{1,10}\/event\/\d{1,2}\/picks\/?$/
];
export default {
 async fetch(req,env,ctx){
  const u=new URL(req.url);
  if(u.pathname==="/health")return Response.json({ok:true,app:"FPL Scout Elite"});
  if(u.pathname.startsWith("/api/")){
   const path=decodeURIComponent(u.pathname.slice(5)+u.search);
   if(!ALLOW.some(x=>x.test(path)))return new Response("API route not allowed",{status:400});
   const key=new Request("https://fpl-edge-cache.invalid/"+path);
   const cache=caches.default;let hit=await cache.match(key);
   if(hit)return hit;
   try{
    const r=await fetch(API+path,{headers:{"User-Agent":"FPL-Scout-Elite/1.0","Accept":"application/json"},cf:{cacheTtl:path.startsWith("entry/")?90:300,cacheEverything:true}});
    if(!r.ok)return new Response("FPL API error "+r.status,{status:r.status});
    const out=new Response(await r.text(),{headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"public, max-age=90"}});
    ctx.waitUntil(cache.put(key,out.clone()));return out;
   }catch(e){return new Response("FPL upstream unavailable",{status:502})}
  }
  if(env.ASSETS)return env.ASSETS.fetch(req);
  return new Response("Not found",{status:404});
 }
};
