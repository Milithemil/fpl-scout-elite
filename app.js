const $=id=>document.getElementById(id);
const S={bootstrap:null,fixtures:[],gw:1,managers:[],squads:[],team:null,tab:"dash",pred:[],model:null};
const T=[["dash","خانه"],["elite","مدیران برتر"],["ownership","مالکیت"],["captain","کاپیتان"],["players","بازیکنان"],["predict","پیش‌بینی"],["myteam","تیم من"],["method","روش تحلیل"]];
const api=async(path)=>{let r=await fetch("/api/"+path);if(!r.ok)throw Error(await r.text());return r.json()};
const el=p=>S.bootstrap?.elements?.find(x=>x.id===+p)||{};
const club=id=>S.bootstrap?.teams?.find(x=>x.id===+id)?.short_name||"—";
const fmt=(x,n=1)=>x!==null&&x!==undefined&&x!==""&&Number.isFinite(+x)?(+x).toFixed(n):"—";
const safe=x=>String(x??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const say=x=>$("task").textContent=x;
const metric=(a,b)=>`<div class="metric"><span>${a}</span><strong>${b}</strong></div>`;
const table=(heads,rows)=>`<div class="tablewrap"><table><thead><tr>${heads.map(x=>`<th>${safe(x)}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(x=>`<td>${safe(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
function tabs(){ $("tabs").innerHTML=T.map(([k,n])=>`<button data-tab="${k}" class="${S.tab===k?"active":""}">${n}</button>`).join("");$("tabs").querySelectorAll("button").forEach(b=>b.onclick=()=>{S.tab=b.dataset.tab;render()})}
async function load(){
 $("refresh").disabled=true;
 try{
  say("دریافت اطلاعات پایه FPL…");
  const [b,f]=await Promise.all([api("bootstrap-static"),api("fixtures")]);
  S.bootstrap=b;S.fixtures=f;
  const events=b.events||[];$("gw").innerHTML=events.map(e=>`<option value="${e.id}">${e.name}</option>`).join("");
  const current=events.find(e=>e.is_current)||events.find(e=>e.is_next)||events.filter(e=>e.finished).at(-1)||events[0];
  S.gw=current?.id||1;$("gw").value=S.gw;
  $("status").textContent="متصل به داده‌های FPL";
  say("اطلاعات پایه دریافت شد. برای تحلیل سهم مدیران برتر، تحلیل ترکیب‌ها را اجرا کنید.");
  render();
 }catch(e){$("status").textContent="عدم اتصال";say("خطا در دریافت داده: "+e.message)}
 finally{$("refresh").disabled=false}
}
async function getManagers(){
 const n=+$("sample").value;let all=[];
 for(let p=1;p<=Math.ceil(n/50);p++){
  const d=await api(`leagues-classic/314/standings?page_standings=${p}`);
  all.push(...(d.standings?.results||[]));$("progress").value=100*all.length/n;
  say(`دریافت مدیران: ${Math.min(all.length,n)} از ${n}`);
 }
 S.managers=all.slice(0,n);return S.managers;
}
async function getSquads(){
 S.squads=[];let i=0,failed=0;const gw=S.gw;
 const jobs=Array.from({length:4},async()=>{while(i<S.managers.length){
  const m=S.managers[i++];
  try{const d=await api(`entry/${m.entry}/event/${gw}/picks`);S.squads.push({m,picks:d.picks||[],history:d.entry_history||{}})}
  catch(e){failed++}
  $("progress").value=100*S.squads.length/S.managers.length;
  say(`ترکیب‌ها: ${S.squads.length} موفق · ${failed} ناموفق`);
 }});
 await Promise.all(jobs);
}
function shares(){
 const c=new Map();let total=0;
 for(const x of S.squads){const ids=new Set(x.picks.map(p=>p.element));ids.forEach(id=>c.set(id,(c.get(id)||0)+1));total++}
 return {total,rows:[...c].map(([id,n])=>({p:el(id),n,pct:total?100*n/total:0})).sort((a,b)=>b.pct-a.pct)};
}
function prediction(p){
 // Only show the official FPL estimate until a trained model passes temporal validation.
 const ep=p.ep_next;
 return {value:ep===null||ep===undefined||ep===""?null:Number(ep),source:"برآورد رسمی FPL"};
}
function render(){
 tabs();let c=$("content");
 if(!S.bootstrap){c.innerHTML='<div class="panel empty">برای دریافت اطلاعات فصل، دکمه به‌روزرسانی را بزنید.</div>';return}
 if(S.tab==="dash"){
 c.innerHTML=`<div class="panel"><h2>نمای کلی فصل</h2><div class="grid">${metric("بازیکنان",S.bootstrap.elements.length)}${metric("باشگاه‌ها",S.bootstrap.teams.length)}${metric("هفته تحلیل",S.gw)}${metric("مدیران نمونه",S.managers.length)}${metric("ترکیب دریافت‌شده",S.squads.length)}${metric("مسابقات ثبت‌شده",S.fixtures.length)}${metric("فصل","۲۰۲۶/۲۷")}${metric("وضعیت آرشیو","در حال ساخت")}</div><p class="notice">ابتدا ۱۰۰ مدیر برتر را انتخاب و ترکیب آن‌ها را دریافت کن. دریافت ۱۲۰۰ ترکیب ممکن است طول بکشد و در API عمومی با خطا یا محدودیت مواجه شود.</p></div>
 <div class="panel"><h2>بازیکنان با بیشترین امتیاز تا این لحظه</h2>${table(["بازیکن","تیم","قیمت","امتیاز","فرم","مالکیت"],S.bootstrap.elements.slice().sort((a,b)=>b.total_points-a.total_points).slice(0,10).map(p=>[p.web_name,club(p.team),(p.now_cost/10).toFixed(1),p.total_points,p.form,p.selected_by_percent+"%"]))}</div>`;
 }
 if(S.tab==="elite"){
 c.innerHTML=`<div class="panel"><h2>مدیران برتر Overall</h2><p class="muted">نمونه بر اساس رتبه کل رسمی FPL انتخاب می‌شود. API عمومی، پرچم قطعی و قابل اتکایی برای «رهاشده بودن تیم» ارائه نمی‌کند؛ فیلتر فعالیت پس از آرشیو چند هفته‌ای با معیار شفاف اضافه خواهد شد.</p>${table(["رتبه","مدیر","تیم","امتیاز","شناسه"],S.managers.map(m=>[m.rank,m.player_name,m.entry_name,m.total,m.entry]))}</div>`;
 }
 if(S.tab==="ownership"){
 const {total,rows}=shares();
 c.innerHTML=`<div class="panel"><h2>مالکیت الیت در برابر کل بازیکنان FPL</h2><div class="grid">${metric("ترکیب موفق",total)}${metric("بازیکنان انتخاب‌شده",rows.length)}</div><p class="muted">مالکیت الیت = تعداد ترکیب‌های منتخب‌کننده ÷ تعداد ترکیب‌های دریافت‌شده. مالکیت عمومی از فیلد FPL می‌آید.</p>${table(["بازیکن","تیم","پست","الیت","عمومی","اختلاف","فرم"],S.bootstrap.elements.map(p=>{let r=rows.find(x=>x.p.id===p.id);let a=r?.pct||0,b=+p.selected_by_percent||0;return[p.web_name,club(p.team),["","دروازه‌بان","مدافع","هافبک","مهاجم"][p.element_type],fmt(a)+"%",b+"%",fmt(a-b)+"%",p.form]}).sort((a,b)=>parseFloat(b[3])-parseFloat(a[3])))}</div>`;
 }
 if(S.tab==="captain"){
 const m=new Map();let n=0;S.squads.forEach(x=>{let p=x.picks.find(y=>y.is_captain);if(p){m.set(p.element,(m.get(p.element)||0)+1);n++}});
 const rows=[...m].map(([id,count])=>({p:el(id),count})).sort((a,b)=>b.count-a.count);
 c.innerHTML=`<div class="panel"><h2>کاپیتان‌های مدیران برتر</h2><div class="grid">${metric("کاپیتان دریافت‌شده",n)}${metric("گزینه‌های انتخابی",rows.length)}</div>${table(["بازیکن","تیم","تعداد","سهم نمونه","مالکیت عمومی"],rows.map(x=>[x.p.web_name,club(x.p.team),x.count,fmt(100*x.count/(n||1))+"%",x.p.selected_by_percent+"%"]))}</div>`;
 }
 if(S.tab==="players"||S.tab==="predict"){
 const list=S.bootstrap.elements.slice().sort((a,b)=>prediction(b).value-prediction(a).value);
 c.innerHTML=`<div class="panel"><h2>${S.tab==="players"?"مرور بازیکنان":"برآورد امتیاز بازیکنان"}</h2><p class="notice">نسخه فعلی از برآورد رسمی FPL و شاخص‌های عمومی برای رتبه‌بندی استفاده می‌کند. خروجی مدل ML فقط پس از آموزش روی داده تاریخی و بک‌تست زمانی نمایش داده خواهد شد.</p>${table(["بازیکن","تیم","پست","قیمت","فرم","دقایق","xG","xA","امتیاز فصل","برآورد هفته"],list.slice(0,100).map(p=>[p.web_name,club(p.team),["","GK","DEF","MID","FWD"][p.element_type],(p.now_cost/10).toFixed(1),p.form,p.minutes,fmt(p.expected_goals,2),fmt(p.expected_assists,2),p.total_points,fmt(prediction(p).value)]))}</div>`;
 }
 if(S.tab==="myteam"){
 c.innerHTML=`<div class="panel"><h2>تحلیل تیم شخصی</h2><div class="row"><div class="field"><label>شناسه تیم FPL</label><input id="entryInput" inputmode="numeric" value="${$("teamId").value}" placeholder="شناسه عددی"></div><button class="primary" id="fetchTeam">تحلیل تیم</button></div><div id="teamResult" class="muted">شناسه تیم را وارد کن تا ترکیب و مالکیت الیت مقایسه شود.</div></div>`;
 $("fetchTeam").onclick=async()=>{try{let id=$("entryInput").value.trim();if(!/^\d+$/.test(id))throw Error("شناسه باید عدد باشد");$("teamId").value=id;let d=await api(`entry/${id}/event/${S.gw}/picks`);S.team=d;let {rows}=shares();$("teamResult").innerHTML=table(["بازیکن","تیم","نقش","مالکیت الیت","عمومی"],d.picks.map(x=>{let p=el(x.element),r=rows.find(z=>z.p.id===p.id);return[p.web_name,club(p.team),x.is_captain?"کاپیتان":x.position<=11?"اصلی":"نیمکت",fmt(r?.pct||0)+"%",p.selected_by_percent+"%"]}))}catch(e){$("teamResult").textContent="خطا: "+e.message}};
 }
 if(S.tab==="method"){
 c.innerHTML=`<div class="panel"><h2>روش تحلیل و کیفیت داده</h2>
 <h3>۱. امتیاز مورد انتظار</h3><p>در این نسخه فقط برآورد رسمی ep_next از FPL نمایش داده می‌شود. تا زمانی که داده تاریخی وارد، مدل آموزش و روی بازه زمانی دیده‌نشده ارزیابی نشده باشد، عدد جایگزین ساختگی تولید نمی‌کنیم.</p>
 <h3>۲. مدل یادگیری ماشین</h3><p>اسکریپت آموزش train_model.py در ریشه مخزن قرار دارد. ورودی‌ها فقط از هفته‌های قبل ساخته می‌شوند: میانگین متحرک ۳ هفته‌ای امتیاز، دقایق، xG، xA و Bonus. هدف، امتیاز هفته بعد است. ارزیابی با جداسازی زمانی انجام می‌شود، نه تقسیم تصادفی.</p>
 <h3>۳. معیارهای ارزیابی</h3><p>MAE و RMSE و مقایسه با baseline میانگین ۳ هفته گذشته. مدل تنها زمانی در برنامه فعال می‌شود که روی بازه زمانی دیده‌نشده از baseline بهتر باشد.</p>
 <h3>۴. محدودیت‌های داده</h3><p>تاریخچه ترکیب مدیران برتر در مخزن تاریخی موجود نیست و از API زنده فقط در دسترس بودن endpointهای مربوط به هر هفته را می‌توان انتظار داشت. آرشیو مدیران از زمان راه‌اندازی خودمان ساخته خواهد شد.</p>
 <h3>۵. فیلتر مدیر فعال</h3><p>به‌جای حذف سلیقه‌ای، شاخص فعالیت بر اساس حضور در هفته‌های اخیر و ثبت انتخاب/ترکیب محاسبه و قابل تنظیم می‌شود. این نسخه هنوز فیلتر نهایی فعالیت را پیاده نکرده است.</p>
 </div>`;
 }
}
$("refresh").onclick=load;
$("analyze").onclick=async()=>{try{if(!S.bootstrap)await load();await getManagers();await getSquads();say(`تمام شد؛ ${S.squads.length} ترکیب دریافت شد.`);render()}catch(e){say("خطا: "+e.message)}};
$("gw").onchange=()=>{S.gw=+$("gw").value;S.squads=[];say("هفته تغییر کرد؛ ترکیب‌ها را دوباره دریافت کنید.")};
$("sample").onchange=()=>{S.managers=[];S.squads=[]};
load();
