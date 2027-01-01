const $=id=>document.getElementById(id);
const S={boot:null,fixtures:[],gw:1,managers:[],squads:[],mine:null,tab:"dash",model:null,modelError:null};
const T=[["dash","خانه"],["elite","مدیران برتر"],["ownership","مالکیت"],["captain","کاپیتان"],["players","بازیکنان"],["predict","پیش‌بینی"],["myteam","تیم من"],["ml","آزمایشگاه ML"]];
const api=async(path)=>{const r=await fetch("/api/"+path);if(!r.ok)throw Error(`خطای API ${r.status}: ${(await r.text()).slice(0,120)}`);return r.json()};
const esc=x=>String(x??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const player=id=>S.boot?.elements?.find(p=>p.id===+id)||{};
const club=id=>S.boot?.teams?.find(t=>t.id===+id)?.short_name||"—";
const pos=p=>({1:"دروازه‌بان",2:"مدافع",3:"هافبک",4:"مهاجم"}[p.element_type]||"—");
const price=p=>p.now_cost==null?"—":(p.now_cost/10).toFixed(1);
const fmt=(x,n=1)=>Number.isFinite(+x)?(+x).toFixed(n):"—";
const say=x=>$("task").textContent=x;
const metric=(a,b)=>`<div class="metric"><span>${esc(a)}</span><strong>${esc(b)}</strong></div>`;
const table=(heads,rows)=>`<div class="tablewrap"><table><thead><tr>${heads.map(x=>`<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(x=>`<td>${esc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
function tabs(){ $("tabs").innerHTML=T.map(([k,n])=>`<button data-tab="${k}" class="${S.tab===k?"active":""}">${n}</button>`).join("");$("tabs").querySelectorAll("button").forEach(b=>b.onclick=()=>{S.tab=b.dataset.tab;render()})}
async function load(){
 $("refresh").disabled=true;
 try{
  say("دریافت اطلاعات زنده FPL…");
  const [b,f,m]=await Promise.all([api("bootstrap-static"),api("fixtures"),fetch("/model.json").then(r=>r.ok?r.json():null).catch(()=>null)]);
  S.boot=b;S.fixtures=f;S.model=m;
  const events=b.events||[];$("gw").innerHTML=events.map(e=>`<option value="${e.id}">${esc(e.name)}</option>`).join("");
  const current=events.find(e=>e.is_current)||events.find(e=>e.is_next)||events.filter(e=>e.finished).at(-1)||events[0];
  S.gw=current?.id||1;$("gw").value=S.gw;
  $("status").textContent="متصل به داده‌های FPL";
  say("اطلاعات پایه دریافت شد. برای تحلیل سهم مدیران برتر، ترکیب‌ها را دریافت کن.");
  render();
 }catch(e){$("status").textContent="عدم اتصال";say("خطا در دریافت داده: "+e.message)}
 finally{$("refresh").disabled=false}
}
async function getManagers(){
 const n=+$("sample").value;let all=[];
 for(let p=1;p<=Math.ceil(n/50);p++){
  const d=await api(`leagues-classic/314/standings?page_standings=${p}`);
  all.push(...(d.standings?.results||[]));$("progress").value=100*Math.min(all.length,n)/n;
  say(`دریافت مدیران: ${Math.min(all.length,n)} از ${n}`);
 }
 S.managers=all.slice(0,n);return S.managers;
}
async function getSquads(){
 S.squads=[];let i=0,failed=0;const gw=S.gw;
 const jobs=Array.from({length:4},async()=>{while(i<S.managers.length){
  const m=S.managers[i++];
  try{const d=await api(`entry/${m.entry}/event/${gw}/picks`);if(d.picks?.length)S.squads.push({m,picks:d.picks,history:d.entry_history||{}})}
  catch(e){failed++}
  $("progress").value=100*(S.squads.length+failed)/S.managers.length;
  say(`ترکیب‌ها: ${S.squads.length} موفق · ${failed} ناموفق`);
 }});
 await Promise.all(jobs);
}
function shares(){
 const c=new Map();let total=0;
 for(const x of S.squads){const ids=new Set(x.picks.map(p=>p.element));ids.forEach(id=>c.set(id,(c.get(id)||0)+1));total++}
 return {total,rows:[...c].map(([id,n])=>({p:player(id),n,pct:total?100*n/total:0})).sort((a,b)=>b.pct-a.pct)};
}
function modelFeatures(p){
 const gwCount=Math.max(1,(S.boot?.events||[]).filter(e=>e.finished).length);
 const next=S.fixtures.filter(f=>f.event===S.gw&&(f.team_h===p.team||f.team_a===p.team));
 const home=next.length?next.filter(f=>f.team_h===p.team).length/next.length:0.5;
 return [
  (+p.total_points||0)/gwCount,(+p.minutes||0)/gwCount,(+p.bonus||0)/gwCount,
  (+p.expected_goals||0)/gwCount,(+p.expected_assists||0)/gwCount,
  (+p.creativity||0)/gwCount,(+p.threat||0)/gwCount,(+p.influence||0)/gwCount,
  (+p.now_cost||0)/10,home
 ];
}
function predict(p){
 const m=S.model;
 if(m?.accepted===true&&m.coefficients?.length===m.features?.length){
  const x=modelFeatures(p);const value=Math.max(0,m.intercept+x.reduce((s,v,i)=>s+v*m.coefficients[i],0));
  return {value,source:"مدل ML تأییدشده",accepted:true};
 }
 return {value:+p.ep_next||0,source:"تخمین رسمی FPL",accepted:false};
}
function render(){
 tabs();const c=$("content");
 if(!S.boot){c.innerHTML='<div class="panel empty">برای دریافت اطلاعات فصل، دکمه به‌روزرسانی را بزن.</div>';return}
 const completed=S.boot.events.filter(e=>e.finished).length;
 if(S.tab==="dash"){
  c.innerHTML=`<div class="panel"><h2>نمای کلی فصل</h2><div class="grid">${metric("بازیکنان",S.boot.elements.length)}${metric("باشگاه‌ها",S.boot.teams.length)}${metric("هفته‌های تکمیل‌شده",completed)}${metric("مدیران نمونه",S.managers.length)}${metric("ترکیب‌های دریافت‌شده",S.squads.length)}${metric("مسابقات",S.fixtures.length)}${metric("هفته تحلیل",S.gw)}${metric("مدل ML",S.model?.accepted?"تأییدشده":"در مرحله پژوهش")}</div><p class="notice">برای تحلیل الیت، ابتدا ۱۰۰ مدیر برتر را انتخاب کن و سپس «تحلیل ترکیب مدیران» را بزن. دریافت ۱۲۰۰ ترکیب ممکن است زمان‌بر باشد.</p></div>
  <div class="panel"><h2>بیشترین امتیاز فصل</h2>${table(["بازیکن","باشگاه","پست","قیمت","امتیاز","فرم","مالکیت"],S.boot.elements.slice().sort((a,b)=>b.total_points-a.total_points).slice(0,10).map(p=>[p.web_name,club(p.team),pos(p),price(p),p.total_points,p.form,p.selected_by_percent+"%"]))}</div>`;
 }
 if(S.tab==="elite"){
  c.innerHTML=`<div class="panel"><h2>مدیران برتر Overall</h2><p class="muted">رتبه‌بندی از لیگ کلی رسمی FPL دریافت می‌شود. ترکیب هفته انتخابی جداگانه دریافت می‌شود.</p>${table(["رتبه","مدیر","تیم","امتیاز کل","شناسه تیم","ترکیب"],S.managers.map(m=>[m.rank,m.player_name,m.entry_name,m.total,m.entry,S.squads.some(x=>x.m.entry===m.entry)?"دریافت شد":"—"]))}</div>`;
 }
 if(S.tab==="ownership"){
  const {total,rows}=shares();const map=new Map(rows.map(x=>[x.p.id,x]));
  c.innerHTML=`<div class="panel"><h2>مالکیت الیت در برابر کل جامعه FPL</h2><div class="grid">${metric("ترکیب‌های موفق",total)}${metric("بازیکنان انتخاب‌شده",rows.length)}</div><p class="muted">مالکیت الیت از ترکیب مدیران دریافت‌شده محاسبه می‌شود. مالکیت عمومی از فیلد رسمی selected_by_percent می‌آید و لزوماً فقط مدیران فعال را شامل نمی‌شود.</p>${table(["بازیکن","باشگاه","پست","مالکیت الیت","مالکیت عمومی","اختلاف","فرم","امتیاز کل"],S.boot.elements.map(p=>{const r=map.get(p.id),a=r?.pct||0,b=+p.selected_by_percent||0;return[p.web_name,club(p.team),pos(p),fmt(a)+"%",b+"%",fmt(a-b)+"%",p.form,p.total_points]}).sort((a,b)=>parseFloat(b[3])-parseFloat(a[3])))}</div>`;
 }
 if(S.tab==="captain"){
  const m=new Map();let n=0;S.squads.forEach(x=>{const p=x.picks.find(y=>y.is_captain);if(p){m.set(p.element,(m.get(p.element)||0)+1);n++}});
  const rows=[...m].map(([id,count])=>({p:player(id),count})).sort((a,b)=>b.count-a.count);
  c.innerHTML=`<div class="panel"><h2>کاپیتان‌های مدیران برتر</h2><div class="grid">${metric("کاپیتان دریافت‌شده",n)}${metric("گزینه‌های انتخابی",rows.length)}</div>${table(["بازیکن","باشگاه","تعداد انتخاب","سهم نمونه","مالکیت عمومی","فرم"],rows.map(x=>[x.p.web_name,club(x.p.team),x.count,fmt(100*x.count/(n||1))+"%",x.p.selected_by_percent+"%",x.p.form]))}</div>`;
 }
 if(S.tab==="players"||S.tab==="predict"){
  const list=S.boot.elements.slice().map(p=>({p,pr:predict(p)})).sort((a,b)=>b.pr.value-a.pr.value);
  c.innerHTML=`<div class="panel"><h2>${S.tab==="players"?"مرور بازیکنان":"برآورد امتیاز هفته"}</h2><p class="notice">${S.model?.accepted?"مدل اختصاصی از نظر آزمون زمانی از خط پایه بهتر بوده است.":"مدل پژوهشی هنوز از خط پایه ساده بهتر نشده؛ بنابراین برای جلوگیری از نمایش پیش‌بینی گمراه‌کننده، فعلاً تخمین رسمی FPL نمایش داده می‌شود."}</p>${table(["بازیکن","باشگاه","پست","قیمت","فرم","دقایق","xG","xA","امتیاز فصل","برآورد","منبع"],list.slice(0,100).map(({p,pr})=>[p.web_name,club(p.team),pos(p),price(p),p.form,p.minutes,fmt(p.expected_goals,2),fmt(p.expected_assists,2),p.total_points,fmt(pr.value),pr.source]))}</div>`;
 }
 if(S.tab==="myteam"){
  c.innerHTML=`<div class="panel"><h2>تحلیل تیم شخصی</h2><div class="row"><div class="field"><label>شناسه تیم FPL</label><input id="entryInput" inputmode="numeric" value="${esc($("teamId").value)}" placeholder="شناسه عددی"></div><button class="primary" id="fetchTeam">دریافت تیم</button></div><div id="teamResult" class="muted">شناسه تیم را وارد کن.</div></div>`;
  $("fetchTeam").onclick=async()=>{try{const id=$("entryInput").value.trim();if(!/^\d+$/.test(id))throw Error("شناسه باید عدد باشد");$("teamId").value=id;const d=await api(`entry/${id}/event/${S.gw}/picks`);S.mine=d;const {rows}=shares();$("teamResult").innerHTML=table(["بازیکن","باشگاه","نقش","مالکیت الیت","عمومی"],d.picks.map(x=>{const p=player(x.element),r=rows.find(z=>z.p.id===p.id);return[p.web_name,club(p.team),x.is_captain?"کاپیتان":x.position<=11?"اصلی":"نیمکت",fmt(r?.pct||0)+"%",p.selected_by_percent+"%"]}))}catch(e){$("teamResult").textContent="خطا: "+e.message}};
 }
 if(S.tab==="ml"){
  const m=S.model;
  c.innerHTML=`<div class="panel"><h2>آزمایشگاه یادگیری ماشین</h2>${m?`<div class="grid">${metric("نسخه مدل",m.model_version)}${metric("نمونه آموزش",m.train_rows?.toLocaleString("fa-IR"))}${metric("نمونه آزمون",m.test_rows?.toLocaleString("fa-IR"))}${metric("وضعیت",m.accepted?"تأییدشده":"تأییدنشده")}</div><h3>نتیجه آزمون خارج از نمونه</h3>${table(["معیار","مدل Ridge","خط پایه میانگین امتیاز"],[["MAE",fmt(m.mae,4),fmt(m.baseline_mae,4)],["RMSE",fmt(m.rmse,4),"—"]])}<p class="notice">${m.accepted?"مدل از خط پایه بهتر بوده و قابل بررسی برای انتشار است.":"مدل فعلی در آزمون فصل ۲۰۲۵/۲۶ به خط پایه نرسیده است؛ در نتیجه در پیش‌بینی زنده استفاده نمی‌شود."}</p><h3>اهمیت نسبی عوامل (Permutation Importance)</h3>${table(["عامل","افزایش MAE پس از جابه‌جایی","ضریب مدل"],(m.feature_importance||[]).map(x=>[x.feature,fmt(x.permutation_mae_increase,4),fmt(x.coefficient,4)]))}<p class="muted">Permutation importance نشان می‌دهد وقتی یک ستون در داده آزمون به‌هم می‌ریزد، خطا چقدر تغییر می‌کند؛ این معیار علیت نیست.</p>`:`<p>فایل گزارش مدل پیدا نشد. پس از آپلود model.json این بخش فعال می‌شود.</p>`}
  <h3>منطق پژوهش</h3><p>مدل با آمار تجمعی بازیکن تا پایان هفته قبل، امتیاز هفته بعد را پیش‌بینی می‌کند. فصل ۲۰۲۵/۲۶ به‌طور کامل برای آزمون کنار گذاشته شده است تا داده آینده وارد آموزش نشود.</p></div>`;
 }
}
$("refresh").onclick=load;
$("analyze").onclick=async()=>{try{$("analyze").disabled=true;if(!S.boot)await load();await getManagers();await getSquads();say(`تمام شد؛ ${S.squads.length} ترکیب موفق دریافت شد.`);render()}catch(e){say("خطا: "+e.message)}finally{$("analyze").disabled=false}};
$("gw").onchange=()=>{S.gw=+$("gw").value;S.squads=[];say("هفته تغییر کرد؛ ترکیب مدیران را دوباره دریافت کن.")};
$("sample").onchange=()=>{S.managers=[];S.squads=[]};
load();
