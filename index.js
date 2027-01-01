const FPL="https://fantasy.premierleague.com/api/";
const ALLOWED=[
 /^bootstrap-static\/?$/,
 /^fixtures\/?$/,
 /^leagues-classic\/314\/standings\/?\?page_standings=\d{1,2}$/,
 /^entry\/\d{1,10}\/event\/\d{1,2}\/picks\/?$/,
 /^element-summary\/\d{1,6}\/?$/
];
export default {
 async fetch(request,env,ctx){
  const u=new URL(request.url);
  if(u.pathname==="/api/health")return Response.json({ok:true,service:"FPL Scout Elite vNext",db:!!env.DB});
  if(u.pathname.startsWith("/api/")){
   const path=decodeURIComponent(u.pathname.slice(5)+u.search);
   if(!ALLOWED.some(r=>r.test(path)))return new Response("API route not allowed",{status:400});
   const key=new Request("https://fpl-scout-cache.invalid/"+path),cache=caches.default;
   const hit=await cache.match(key);if(hit)return hit;
   try{
    const upstream=await fetch(FPL+path,{headers:{"Accept":"application/json","User-Agent":"FPL-Scout-Elite/4.0"},cf:{cacheTtl:path.startsWith("entry/")?45:path.startsWith("element-summary/")?600:180,cacheEverything:true}});
    if(!upstream.ok)return new Response("FPL API returned "+upstream.status,{status:upstream.status});
    const response=new Response(await upstream.text(),{headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"public, max-age=60","Access-Control-Allow-Origin":"*"}});
    ctx.waitUntil(cache.put(key,response.clone()));return response;
   }catch(e){return new Response("FPL API unavailable",{status:502})}
  }
  return env.ASSETS.fetch(request);
 },
 async scheduled(controller,env,ctx){
  if(env.DB)ctx.waitUntil(syncFPL(env));
 }
};
async function syncFPL(env){
 const [b,fixtures]=await Promise.all([fetch(FPL+"bootstrap-static/").then(r=>r.json()),fetch(FPL+"fixtures/").then(r=>r.json())]);
 const y=new Date().getUTCFullYear(),m=new Date().getUTCMonth(),season=m>=6?`${y}-${String(y+1).slice(-2)}`:`${y-1}-${String(y).slice(-2)}`;
 await env.DB.prepare("INSERT OR IGNORE INTO seasons(season_id,label,source) VALUES(?,?,?)").bind(season,season,"Official FPL API").run();
 const q=[];
 for(const t of b.teams||[])q.push(env.DB.prepare("INSERT OR REPLACE INTO teams(season_id,team_id,name,short_name) VALUES(?,?,?,?)").bind(season,t.id,t.name,t.short_name));
 for(const p of b.elements||[])q.push(env.DB.prepare("INSERT OR REPLACE INTO players(season_id,player_id,web_name,team_id,position,now_cost,total_points,minutes,form,points_per_game,selected_by_percent,expected_goals,expected_assists,creativity,threat,influence,status,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)").bind(season,p.id,p.web_name,p.team,p.element_type,p.now_cost,p.total_points,p.minutes,p.form,p.points_per_game,p.selected_by_percent,p.expected_goals,p.expected_assists,p.creativity,p.threat,p.influence,p.status));
 for(const f of fixtures||[])q.push(env.DB.prepare("INSERT OR REPLACE INTO fixtures(season_id,fixture_id,gameweek,team_h,team_a,team_h_difficulty,team_a_difficulty,kickoff_time,team_h_score,team_a_score,finished) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(season,f.id,f.event,f.team_h,f.team_a,f.team_h_difficulty,f.team_a_difficulty,f.kickoff_time,f.team_h_score,f.team_a_score,f.finished?1:0));
 for(let i=0;i<q.length;i+=50)await env.DB.batch(q.slice(i,i+50));
 const last=(b.events||[]).filter(e=>e.finished).sort((a,b)=>b.id-a.id)[0];
 if(last){const live=await fetch(FPL+`event/${last.id}/live/`).then(r=>r.json());const s=(live.elements||[]).map(e=>{const x=e.stats||{};return env.DB.prepare("INSERT OR REPLACE INTO gameweek_player_stats(season_id,gameweek,player_id,minutes,total_points,goals_scored,assists,clean_sheets,goals_conceded,bonus,bps,saves,expected_goals,expected_assists,expected_goal_involvements,expected_goals_conceded) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(season,last.id,e.id,x.minutes||0,x.total_points||0,x.goals_scored||0,x.assists||0,x.clean_sheets||0,x.goals_conceded||0,x.bonus||0,x.bps||0,x.saves||0,x.expected_goals??null,x.expected_assists??null,x.expected_goal_involvements??null,x.expected_goals_conceded??null)});for(let i=0;i<s.length;i+=50)await env.DB.batch(s.slice(i,i+50))}
 await env.DB.prepare("INSERT INTO sync_runs(source,season_id,gameweek,status,rows_written) VALUES(?,?,?,?,?)").bind("FPL API",season,last?.id||null,"success",q.length).run();
}
