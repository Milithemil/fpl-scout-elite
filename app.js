const $=id=>document.getElementById(id);
const S={boot:null,fixtures:[],gw:null,last:null,elite:[],squads:[],tab:"ownership",sort:{key:"elite",dir:-1},mine:null};
const api=async p=>{const r=await fetch("/api/"+p);if(!r.ok)throw Error(`API ${r.status}: ${(await r.text()).slice(0,120)}`);return r.json()};
const esc=x=>String(x??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const team=id=>S.boot.teams.find(t=>t.id===+id)||{};
const pos=p=>({1:"دروازه‌بان",2:"مدافع",3:"هافبک",4:"مهاجم"}[p.element_type]||"—");
const price=p=>(p.now_cost/10).toFixed(1);
const num=(x,d=1)=>Number.isFinite(+x)?(+x).toFixed(d):"—";
const metric=(a,b)=>`<div class="metric"><span>${esc(a)}</span><strong>${esc(b)}</strong></div>`;
const events=()=>S.boot.events||[];
const players=()=>S.boot.elements||[];
function inferWeeks(){
 const ev=events(),current=ev.find(e=>e.is_current),next=ev.find(e=>e.is_next);
 const last=[...ev].filter(e=>e.finished).sort((a,b)=>b.id-a.id)[0];
 const upcoming=current&&!current.finished?current:next||current;
 S.gw=upcoming?.id||last?.id||1;S.last=last?.id||null;
 $("cycle").textContent=`هفته هدف خودکار: ${S.gw} · آخرین هفته تکمیل‌شده: ${S.last??"هنوز ثبت نشده"}`;
 $("season").textContent=`فصل ${S.boot.game_settings?.season||"جاری"} · هفته ${S.gw}`;
}
async function load(){
 $("refresh").disabled=true;
 try{
  const [b,f]=await Promise.all([api("bootstrap-static"),api("fixtures")]);
  S.boot=b;S.fixtures=f;inferWeeks();
  $("status").textContent="متصل به API رسمی FPL";render();
 }catch(e){$("status").textContent="خطای اتصال";$("content").innerHTML=`<div class="panel notice">${esc(e.message)}</div>`}
 finally{$("refresh").disabled=false}
}
function sortTable(rows,key){
 const d=S.sort.dir;
 return [...rows].sort((a,b)=>{let x=a[key],y=b[key];if(typeof x==="number"&&typeof y==="number")return (x-y)*d;return String(x??"").localeCompare(String(y??""),"fa")*d});
}
function table(headers,rows,keys){
 return `<div class="tablewrap"><table><thead><tr>${headers.map((h,i)=>`<th data-sort="${keys[i]}">${h} ↕</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function ownership(){
 const count=new Map();const n=S.squads.length;
 S.squads.forEach(s=>s.picks.forEach(p=>count.set(p.element,(count.get(p.element)||0)+1)));
 const rows=players().map(p=>{
  const elite=n?100*(count.get(p.id)||0)/n:null;
  const publicOwn=parseFloat(p.selected_by_percent)||0;
  return {id:p.id,name:p.web_name,club:team(p.team).short_name,position:pos(p),elite,publicOwn,diff:elite===null?null:elite-publicOwn,form:parseFloat(p.form)||0,points:p.total_points||0};
 });
 const key=S.sort.key;
 const sorted=sortTable(rows,key);
 const body=sorted.map(p=>[esc(p.name),esc(p.club),esc(p.position),p.elite===null?"—":num(p.elite,1)+"%",num(p.publicOwn,1)+"%",p.diff===null?"—":`<span class="${p.diff>=0?"good":"bad"}">${p.diff>0?"+":""}${num(p.diff,1)}%</span>`,num(p.form,1),p.points]);
 $("content").innerHTML=`<div class="panel"><h2>مالکیت بازیکنان</h2><div class="grid">${metric("نمونه ترکیب دریافت‌شده",n)}${metric("مالکیت عمومی","زنده از API")}${metric("مالکیت مدیران برتر",n?"محاسبه‌شده":"هنوز دریافت نشده")}${metric("هفته ترکیب مدیران",S.last??"—")}</div><p class="notice">ترکیب مدیران مربوط به آخرین هفته تمام‌شده (${S.last??"—"}) است؛ مالکیت عمومی از آخرین پاسخ API است. مقایسه این دو، دو زمان متفاوت را نشان می‌دهد.</p><div class="row"><div class="field"><label>جست‌وجوی بازیکن</label><input id="searchPlayer" placeholder="نام بازیکن…"></div><div class="field"><label>مرتب‌سازی</label><select id="sortPick"><option value="elite">مالکیت مدیران برتر</option><option value="publicOwn">مالکیت عمومی</option><option value="diff">اختلاف مالکیت</option><option value="form">فرم</option><option value="points">امتیاز فصل</option></select></div></div><div id="ownTable">${table(["بازیکن","تیم","پست","مدیران برتر","کل کاربران FPL","اختلاف","فرم","امتیاز"],body,["name","club","position","elite","publicOwn","diff","form","points"])}</div><p class="small">درصد مدیران برتر فقط از ترکیب‌هایی محاسبه می‌شود که API برای نمونه دریافت کرده است؛ مدیران فعال کل جامعه از API به‌صورت تجمیعی قابل استخراج نیستند.</p></div>`;
 $("sortPick").value=S.sort.key;
 $("sortPick").onchange=()=>{S.sort.key=$("sortPick").value;ownership()};
 $("searchPlayer").oninput=e=>{const q=e.target.value.toLowerCase();$("ownTable").querySelectorAll("tbody tr").forEach(tr=>tr.style.display=tr.textContent.toLowerCase().includes(q)?"":"none")};
 $("ownTable").querySelectorAll("th").forEach(th=>th.onclick=()=>{const k=th.dataset.sort;S.sort.dir=S.sort.key===k?-S.sort.dir:-1;S.sort.key=k;ownership()});
}
function recent(history,k,field,mode="avg"){
 const a=history.filter(x=>(x.minutes||0)>0).slice(-k);
 if(!a.length)return 0;const v=a.reduce((s,x)=>s+(+x[field]||0),0);return mode==="sum"?v:v/a.length;
}
async function playerHistory(id){return api(`element-summary/${id}`).then(x=>x.history||[])}
function upcomingFixture(p){
 const f=S.fixtures.filter(x=>!x.finished&&(x.team_h===p.team||x.team_a===p.team)).sort((a,b)=>String(a.kickoff_time).localeCompare(String(b.kickoff_time)))[0];
 if(!f)return null;const home=f.team_h===p.team,opp=home?f.team_a:f.team_h;
 const ranks=tableAt(f.kickoff_time);return {f,home,opp,rank:ranks.find(t=>t.id===opp)?.rank,diff:home?f.team_h_difficulty:f.team_a_difficulty};
}
function tableAt(kickoff){
 const teams=S.boot.teams.map(t=>({id:t.id,pts:0,gf:0,ga:0,gd:0}));
 const map=new Map(teams.map(t=>[t.id,t]));
 const fs=S.fixtures.filter(f=>f.finished&&f.kickoff_time<kickoff).sort((a,b)=>a.kickoff_time.localeCompare(b.kickoff_time));
 fs.forEach(f=>{if(f.team_h_score==null||f.team_a_score==null)return;const h=map.get(f.team_h),a=map.get(f.team_a);if(!h||!a)return;h.gf+=f.team_h_score;h.ga+=f.team_a_score;a.gf+=f.team_a_score;a.ga+=f.team_h_score;if(f.team_h_score>f.team_a_score)h.pts+=3;else if(f.team_h_score<f.team_a_score)a.pts+=3;else{h.pts++;a.pts++}});
 return [...map.values()].sort((a,b)=>b.pts-a.pts||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf).map((t,i)=>({...t,rank:i+1}));
}
function estimate(p,hist){
 const played=hist.filter(x=>(x.minutes||0)>0),last3=played.slice(-3),last5=played.slice(-5);
 const avgPts=recent(hist,5,"total_points"),mins=recent(hist,5,"minutes");
 const xg=recent(hist,5,"expected_goals","sum")/Math.max(1,last5.length);
 const xa=recent(hist,5,"expected_assists","sum")/Math.max(1,last5.length);
 const fixture=upcomingFixture(p),base=parseFloat(p.ep_next)||avgPts;
 const availability=p.status==="a"?1:p.status==="d"?.78:p.status==="i"||p.status==="s"||p.status==="u"?.25:1;
 const minutesFactor=Math.min(1,mins/80);
 const difficulty=fixture?.diff||3;
 const fixtureFactor=1+(3-difficulty)*.055+(fixture?.home?.035:-.015);
 const attacking=(p.element_type===3||p.element_type===4);
 const signal=attacking?(xg*.8+xa*.65):0;
 const prediction=Math.max(0,(base*.65+avgPts*.25+signal*.1)*(.65+.35*minutesFactor)*fixtureFactor*availability);
 return {prediction,avgPts,mins,xg,xa,fixture,availability};
}
async function predictions(){
 const sorted=players().filter(p=>p.minutes>0).sort((a,b)=>(parseFloat(b.ep_next)||0)-(parseFloat(a.ep_next)||0));
 $("content").innerHTML=`<div class="panel"><h2>پیش‌بینی امتیاز هفته ${S.gw}</h2><p class="muted">در حال محاسبه از فرم اخیر، تخمین رسمی FPL، وضعیت بازیکن و فیکسچر…</p><div id="predTable">در حال دریافت تاریخچه بازیکنان…</div></div>`;
 const results=[];let i=0;
 for(const p of sorted.slice(0,100)){
  try{const h=await playerHistory(p.id);const e=estimate(p,h);results.push({p,e});}
  catch(err){results.push({p,e:estimate(p,[])})}
  i++;$("progressText").textContent=`تحلیل ${i} از ${Math.min(100,sorted.length)} بازیکن`;
  $("progress").value=100*i/Math.min(100,sorted.length);
 }
 results.sort((a,b)=>b.e.prediction-a.e.prediction);
 const rows=results.map(({p,e})=>[esc(p.web_name),esc(team(p.team).short_name),pos(p),num(e.prediction,2),num(e.avgPts,1),num(e.mins,0),e.fixture?`${esc(team(e.fixture.opp).short_name)} ${e.fixture.home?"(خانه)":"(خارج)"}`:"—",e.fixture?.diff??"—",p.status==="a"?"آماده":p.status==="d"?"مشکوک":p.status==="i"?"مصدوم":p.status]);
 $("predTable").innerHTML=table(["بازیکن","تیم","پست","امتیاز تخمینی","میانگین ۵ بازی","دقیقه ۵ بازی","حریف","سختی","وضعیت"],rows,["name","club","position","prediction","avgPts","mins","opponent","difficulty","status"]);
 $("progressText").textContent="محاسبه تمام شد.";
 $("progress").value=100;
}
async function myTeam(){
 const id=$("entry").value.trim();if(!/^\d+$/.test(id)){alert("شناسه تیم FPL را وارد کن.");return}
 $("myReport").textContent="در حال دریافت ترکیب…";
 try{const d=await api(`entry/${id}/event/${S.last||S.gw}/picks`);const rows=d.picks.map(x=>{const p=players().find(q=>q.id===x.element)||{};return [esc(p.web_name),esc(team(p.team).short_name),pos(p),x.is_captain?"کاپیتان":x.is_vice_captain?"معاون":x.position<=11?"اصلی":"نیمکت",p.form||"—",p.total_points||"—"]});$("myReport").innerHTML=`<div class="grid">${metric("امتیاز هفته",d.entry_history?.points??"—")}${metric("رتبه هفته",d.entry_history?.rank??"—")}${metric("بانک",d.entry_history?.bank??"—")}${metric("ارزش تیم",d.entry_history?.value??"—")}</div>${table(["بازیکن","تیم","پست","نقش","فرم","امتیاز فصل"],rows,[])}`}
 catch(e){$("myReport").textContent=e.message}
}
function render(){
 document.querySelectorAll("nav button").forEach(b=>b.classList.toggle("active",b.dataset.tab===S.tab));
 if(S.tab==="ownership")ownership();
 if(S.tab==="predict")predictions();
 if(S.tab==="myteam"){$("content").innerHTML=`<div class="panel"><h2>تحلیل تیم شخصی</h2><p class="muted">شناسه تیم را در کادر بالای صفحه وارد کن.</p><button class="primary" id="getTeam">دریافت و تحلیل تیم</button><div id="myReport" class="muted"></div></div>`;$("getTeam").onclick=myTeam}
}
$("tabs").addEventListener("click",e=>{const b=e.target.closest("button[data-tab]");if(b){S.tab=b.dataset.tab;render()}});
$("refresh").onclick=load;
$("loadElite").onclick=async()=>{
 if(!S.boot)await load();
 $("loadElite").disabled=true;S.elite=[];S.squads=[];
 const limit=+$("sample").value,latest=S.last;
 if(!latest){$("progressText").textContent="هنوز هفته‌ای تکمیل نشده است.";return}
 try{
  let page=1;
  while(S.elite.length<limit){
   const d=await api(`leagues-classic/314/standings/?page_standings=${page++}`);
   const got=d.standings?.results||[];if(!got.length)break;
   S.elite.push(...got.slice(0,limit-S.elite.length));
  }
  let cursor=0,done=0,failed=0;
  const worker=async()=>{while(cursor<S.elite.length){const m=S.elite[cursor++];try{const d=await api(`entry/${m.entry}/event/${latest}/picks`);if(d.picks?.length)S.squads.push({manager:m,picks:d.picks})}catch(e){failed++}done++;$("progress").value=100*done/S.elite.length;$("progressText").textContent=`دریافت ترکیب ${done}/${S.elite.length} · ناموفق ${failed}`}}
  await Promise.all(Array.from({length:4},worker));
  S.tab="ownership";render();
  $("progressText").textContent=`${S.squads.length} ترکیب از ${S.elite.length} مدیر دریافت شد؛ مبنای تحلیل هفته ${latest}.`;
 }catch(e){$("progressText").textContent=e.message}
 finally{$("loadElite").disabled=false}
};
load();
