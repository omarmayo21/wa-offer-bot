// The dashboard page (one HTML file, no build step, Arabic RTL, mobile first). All dynamic text is escaped.
const FONT = `"Segoe UI","Noto Sans Arabic","Noto Kufi Arabic","Geeza Pro","Tahoma","Arial",system-ui,sans-serif`;

export const loginPage = (tok, err = '') => `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>بوت العروض</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(160deg,#0f3d3e,#1b6b5a);font-family:${FONT};padding:16px}
.box{background:#fff;border-radius:20px;padding:28px 22px;width:100%;max-width:380px;box-shadow:0 20px 50px rgba(0,0,0,.25);text-align:center}
.logo{width:64px;height:64px;border-radius:18px;background:#e7f5ef;display:grid;place-items:center;font-size:32px;margin:0 auto 12px}
h1{font-size:22px;margin:0 0 4px;color:#12332f}p{margin:0 0 18px;color:#5b6b68;font-size:15px}
input,button{font:inherit;font-size:18px;width:100%;border-radius:14px;min-height:54px;padding:0 16px}
input{border:1.5px solid #cfd8d5;margin-bottom:12px;text-align:center;direction:ltr}input:focus{outline:3px solid #b7e4d3;border-color:#1b6b5a}
button{border:0;background:#1b6b5a;color:#fff;font-weight:700;cursor:pointer}button:active{background:#145546}
.e{background:#fde8e6;color:#a1271b;border-radius:12px;padding:10px;margin-bottom:12px;font-size:15px}
</style>
<form class="box" method="post" action="/login?t=${encodeURIComponent(tok)}"><div class="logo">💬</div><h1>بوت العروض</h1><p>اكتب كلمة السر عشان تدخل</p>
${err ? `<div class="e">${err}</div>` : ''}<input type="password" name="password" placeholder="كلمة السر" autocomplete="current-password" autofocus required><button>دخول</button></form>`;

export const appPage = String.raw`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>بوت العروض</title>
<style>
:root{--ink:#14302c;--mut:#5f706c;--line:#e2e9e6;--bg:#eef3f1;--card:#fff;--brand:#1b6b5a;--brand2:#e7f5ef;--ok:#188a4a;--warn:#b86e00;--bad:#c0392b;--blue:#1d5fd1;--r:16px}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html{font-size:16px}
body{margin:0;background:var(--bg);color:var(--ink);font-family:` + FONT + String.raw`;line-height:1.6;-webkit-text-size-adjust:100%}
header{position:sticky;top:0;z-index:5;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 16px;background:var(--brand);color:#fff}
header h1{font-size:19px;margin:0;display:flex;align-items:center;gap:8px}
header button{background:rgba(255,255,255,.16);color:#fff;border:0;border-radius:10px;min-height:40px;padding:0 14px;font:inherit;font-size:14px;cursor:pointer}
main{max-width:1040px;margin:0 auto;padding:12px;display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
@media(min-width:900px){main{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);align-items:start;padding:18px;gap:16px}.wide{grid-column:1/-1}}
section,.banner{background:var(--card);border-radius:var(--r);padding:14px;box-shadow:0 1px 2px rgba(20,48,44,.06),0 4px 14px rgba(20,48,44,.05);min-width:0}
h2{font-size:17px;margin:0 0 10px;display:flex;align-items:center;gap:8px}
h2 small{font-weight:400;color:var(--mut);font-size:13px}
button{font:inherit;cursor:pointer}
.btn{min-height:48px;padding:0 18px;border-radius:12px;border:1.5px solid var(--line);background:#fff;color:var(--ink);font-size:16px;font-weight:600}
.btn:active{transform:scale(.98)}.btn[disabled]{opacity:.5}
.btn.p{background:var(--brand);border-color:var(--brand);color:#fff}.btn.ok{background:var(--ok);border-color:var(--ok);color:#fff}.btn.d{color:var(--bad);border-color:#f0c7c2}
input,textarea,select{font:inherit;font-size:16px;width:100%;min-height:48px;padding:10px 12px;border:1.5px solid #cfd9d6;border-radius:12px;background:#fff;color:var(--ink)}
input:focus,textarea:focus{outline:3px solid #b7e4d3;border-color:var(--brand)}
textarea{resize:vertical;min-height:84px}
label{display:block;font-size:14px;color:var(--mut);margin:10px 0 4px}
.ltr{direction:ltr;unicode-bidi:isolate;display:inline-block}
.small{color:var(--mut);font-size:14px}

.banner{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.banner .t{display:flex;align-items:center;gap:10px;flex:1 1 220px}.banner .t b{display:block;font-size:16px}.banner .t span{font-size:14px;color:var(--mut)}
.banner.on{background:#fff7dc;border:1.5px solid #f0cf6a}.banner.off{background:#fde8e6;border:1.5px solid #e9a79f}
.ico{font-size:26px}
.alert{background:#fde8e6;border:1px solid #efb3ab;color:#8d2217;padding:10px 12px;border-radius:12px;margin-bottom:8px;font-size:15px}

#chat{display:flex;flex-direction:column;gap:10px}
#tr{display:flex;flex-direction:column;gap:8px;min-height:240px;max-height:52vh;overflow-y:auto;padding:8px 4px;background:#f4f8f6;border-radius:14px;scroll-behavior:smooth}
@media(min-width:900px){#tr{max-height:56vh;min-height:320px}}
.msg{max-width:88%;padding:10px 14px;border-radius:18px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:16px;box-shadow:0 1px 1px rgba(0,0,0,.05)}
.you{align-self:flex-start;background:var(--brand);color:#fff;border-end-start-radius:6px}
.bot{align-self:flex-end;background:#fff;border:1px solid var(--line);border-end-end-radius:6px}
.hint{color:var(--mut);text-align:center;padding:22px 14px;font-size:15px}
.hint .ex{display:inline-block;background:#fff;border:1px dashed #b9c9c4;border-radius:12px;padding:8px 12px;margin-top:8px;color:var(--ink);cursor:pointer;font-size:14px}
.composer{display:flex;gap:8px;align-items:flex-end}
.composer textarea{min-height:56px;max-height:160px;border-radius:16px}
.composer .btn{min-width:84px;min-height:56px;border-radius:16px}
.row2{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}

.vcard{border:1.5px solid var(--line);border-radius:14px;padding:12px;margin-top:8px;background:#fff}
.vcard .tag{display:inline-block;background:var(--brand2);color:var(--brand);font-size:13px;font-weight:700;border-radius:99px;padding:2px 12px;margin-bottom:6px}
.vcard .vt{white-space:pre-wrap;overflow-wrap:anywhere;font-size:16px;line-height:1.7}
.vcard .va{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
.vcard textarea{min-height:140px;margin-top:6px}
.vhead{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px}.vhead b{font-size:16px}
.confirm{border:2px solid var(--blue);background:#f1f6ff;border-radius:16px;padding:14px}
.confirm h3{margin:0 0 8px;font-size:16px;color:var(--blue)}
.kv{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:15px}.kv dt{color:var(--mut)}.kv dd{margin:0;font-weight:600;overflow-wrap:anywhere}
.confirm .acts{display:grid;grid-template-columns:2fr 1fr;gap:8px;margin-top:12px}
.confirm details{margin-top:8px}.confirm summary{cursor:pointer;color:var(--blue);font-size:14px;min-height:32px}
.confirm .full{background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px;white-space:pre-wrap;font-size:15px;margin-top:6px}

.num{border:1.5px solid var(--line);border-radius:14px;padding:12px;margin-bottom:10px}
.num:last-child{margin-bottom:0}
.nh{display:flex;align-items:center;gap:10px}
.dot{width:14px;height:14px;border-radius:50%;flex:none;background:#98a5a1;box-shadow:0 0 0 4px rgba(152,165,161,.2)}
.dot.s-connected{background:var(--ok);box-shadow:0 0 0 4px rgba(24,138,74,.18)}
.dot.s-waiting-for-scan,.dot.s-logged-out{background:var(--warn);box-shadow:0 0 0 4px rgba(184,110,0,.18)}
.dot.s-reconnecting,.dot.s-connecting{background:#c9a400;box-shadow:0 0 0 4px rgba(201,164,0,.18)}
.nh .nm{font-weight:700;font-size:17px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nh .stt{font-size:14px;color:var(--mut)}
.meter{height:8px;background:#e9efed;border-radius:99px;overflow:hidden;margin:10px 0 2px}.meter i{display:block;height:100%;background:var(--brand);border-radius:99px;transition:width .3s}
.num details{margin-top:8px}.num summary{cursor:pointer;min-height:40px;display:flex;align-items:center;color:var(--brand);font-weight:600;font-size:15px}
.pairbox{background:var(--brand2);border-radius:12px;padding:12px;margin-top:6px}
.code{font-size:34px;font-weight:800;letter-spacing:.18em;direction:ltr;text-align:center;background:#fff;border-radius:12px;padding:8px;margin:10px 0;color:var(--ink)}
.steps{margin:6px 0 0;padding-inline-start:20px;font-size:14px;color:var(--ink)}
.two{display:grid;grid-template-columns:1fr 110px;gap:8px}

.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.tile{border:1.5px solid var(--line);border-radius:14px;overflow:hidden;background:#fff;cursor:pointer;text-align:start;padding:0;display:flex;flex-direction:column;min-height:0}
.tile .th{aspect-ratio:4/3;background:#e8efed;display:grid;place-items:center;font-size:30px;color:#8aa09a;overflow:hidden}
.tile .th img{width:100%;height:100%;object-fit:cover;display:block}
.tile .tb{padding:8px 10px}.tile .tb b{display:block;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tile .tb span{font-size:13px;color:var(--mut)}
.tile.add{border-style:dashed;align-items:center;justify-content:center;min-height:130px;color:var(--brand);font-weight:700;font-size:15px;gap:4px;background:var(--brand2)}
.tile.add .plus{font-size:32px;line-height:1}

dialog{border:0;border-radius:20px;padding:0;width:min(560px,94vw);max-height:92vh;box-shadow:0 20px 60px rgba(0,0,0,.35);color:var(--ink);font-family:inherit}
dialog::backdrop{background:rgba(10,30,26,.55)}
.dh{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-bottom:1px solid var(--line);position:sticky;top:0;background:#fff;z-index:1}
.dh b{font-size:18px}.dh button{border:0;background:#eef3f1;border-radius:10px;width:40px;height:40px;font-size:20px}
.db{padding:4px 16px 16px;overflow:auto;max-height:calc(92vh - 70px)}
.thumbs{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}
.thumb{position:relative;width:84px;height:84px;border-radius:10px;overflow:hidden;border:1px solid var(--line)}
.thumb img{width:100%;height:100%;object-fit:cover}.thumb button{position:absolute;top:3px;inset-inline-start:3px;width:28px;height:28px;border-radius:50%;border:0;background:rgba(0,0,0,.65);color:#fff;font-size:15px;line-height:1}
.upl{display:flex;align-items:center;justify-content:center;text-align:center;margin:10px 0 6px;line-height:1.4;padding:10px 14px}.bar{height:8px;background:#e9efed;border-radius:99px;overflow:hidden;margin-top:8px}.bar i{display:block;height:100%;width:0;background:var(--brand);transition:width .25s}
.acts2{display:grid;grid-template-columns:1fr auto;gap:8px;margin-top:16px}

.log{list-style:none;margin:0;padding:0}
.log li{border-bottom:1px solid var(--line);padding:10px 2px;display:grid;grid-template-columns:1fr auto;gap:2px 10px}
.log li:last-child{border:0}
.log .who{font-weight:700;font-size:15px;overflow-wrap:anywhere}.log .meta{grid-column:1/2;color:var(--mut);font-size:13px}
.log .res{grid-row:1/3;grid-column:2;align-self:center;font-size:13px;font-weight:700;padding:3px 10px;border-radius:99px;white-space:nowrap}
.res.sent{background:#e0f5e9;color:var(--ok)}.res.failed,.res.skipped,.res.cancelled{background:#fde8e6;color:var(--bad)}.res.dry-run{background:#fff1cf;color:var(--warn)}
.log .err{grid-column:1/-1;color:var(--bad);font-size:13px}
.empty{color:var(--mut);text-align:center;padding:18px 0;font-size:15px}
</style>
<header><h1><span>💬</span> بوت العروض</h1><button id="out">خروج</button></header>
<main>
<div class="wide" id="alerts"></div>
<div class="wide banner" id="dry"></div>
<section id="chat">
  <h2>الشات <small>اكتب اللي عايزه بالعربي</small></h2>
  <div id="tr"></div>
  <div id="vars"></div>
  <div id="card"></div>
  <div class="composer"><textarea id="in" rows="2" dir="auto" placeholder="اكتب هنا... مثلاً: من B&amp;B ابعت عرض المروج للأرقام دي"></textarea><button class="btn p" id="send">إرسال</button></div>
  <div class="row2"><span class="small" id="q"></span><button class="btn d" id="stop" style="min-height:40px;font-size:14px">وقف الطابور</button></div>
</section>
<section id="numsec"><h2>الأرقام</h2><div id="nums"></div></section>
<section class="wide"><h2>العروض <small>اضغط على العرض عشان تعدله</small></h2><div class="grid" id="offers"></div></section>
<section class="wide"><h2>سجل الإرسال</h2><ul class="log" id="log"></ul></section>
</main>
<dialog id="dlg"><div class="dh"><b id="dt"></b><button id="dx" aria-label="إغلاق">✕</button></div><div class="db" id="db"></div></dialog>
<script>
var $=function(i){return document.getElementById(i)};
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
var ST={sent:'اتبعتت','dry-run':'تجربة',failed:'فشلت',skipped:'اتخطت',cancelled:'اتلغت'};
var EX='من My Business ابعت عرض المروج للرقم 01012345678';
async function api(path,body){
  var r=await fetch(path,{method:body===undefined?'GET':'POST',headers:{'x-requested-with':'dash','content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
  if(r.status===401){location.reload();throw new Error('login')}
  var j=await r.json().catch(function(){return{}});
  if(!r.ok)throw new Error(j.error||('خطأ '+r.status));
  return j}
var S=null,sig={nums:'',offers:'',tr:'',card:'',vars:''};
function focusedIn(id){var a=document.activeElement;return a&&$(id).contains(a)&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)}
function render(){
  var s=S;
  $('alerts').innerHTML=s.notices.slice(-3).map(function(n){return '<div class="alert">'+esc(n.text)+'</div>'}).join('');
  var d=$('dry');
  if(s.dryRun){d.className='wide banner on';d.innerHTML='<div class="t"><span class="ico">🧪</span><div><b>وضع التجربة شغال</b><span>مفيش حاجة بتتبعت فعلاً للعملاء</span></div></div><button id="dryb" class="btn">اقفل وضع التجربة (إرسال فعلي)</button>'}
  else{d.className='wide banner off';d.innerHTML='<div class="t"><span class="ico">🔴</span><div><b>الإرسال فعلي</b><span>الرسائل اللي تأكدها بتتبعت للعملاء</span></div></div><button id="dryb" class="btn ok">ارجع لوضع التجربة</button>'}
  $('dryb').onclick=async function(){
    if(s.dryRun&&!confirm('تقفل وضع التجربة؟ أي رسالة تأكدها هتتبعت للعملاء فعلاً.'))return;
    await api('/api/dry',{on:!s.dryRun}).catch(function(e){alert(e.message)});poll()};
  var ts=JSON.stringify(s.transcript);
  if(ts!==sig.tr){sig.tr=ts;var tr=$('tr');
    tr.innerHTML=s.transcript.map(function(m){return '<div class="msg '+m.who+'" dir="auto">'+esc(m.text)+'</div>'}).join('')||'<div class="hint">قولي عايز تبعت إيه وعلى مين.<br><span class="ex" id="ex">'+esc(EX)+'</span></div>';
    var ex=$('ex');if(ex)ex.onclick=function(){$('in').value=EX;$('in').focus()};
    tr.scrollTop=tr.scrollHeight}
  var vw=s.variants,vs=JSON.stringify(vw);
  if(vs!==sig.vars&&!focusedIn('vars')){sig.vars=vs;renderVars()}
  var c=s.card,cs=JSON.stringify(c);
  if(cs!==sig.card){sig.card=cs;
  $('card').innerHTML=c?('<div class="confirm"><h3>راجع قبل الإرسال</h3><dl class="kv"><dt>هيتبعت من</dt><dd>'+esc(c.account||'؟')+(c.number?' <span class="ltr">+'+esc(c.number)+'</span>':'')+'</dd><dt>العرض</dt><dd>'+esc(c.offer)+'</dd><dt>عدد الأرقام</dt><dd>'+c.recipients+'</dd><dt>أول سطر</dt><dd dir="auto">'+esc(c.firstLine)+'</dd><dt>الصور</dt><dd>'+c.images+'</dd>'+(c.remainingToday!=null?'<dt>المتبقي النهارده</dt><dd>'+c.remainingToday+'</dd>':'')+'</dl>'+(c.errors.length?'<div class="alert" style="margin-top:8px">'+esc(c.errors.join(' / '))+'</div>':'')+'<p class="small" style="margin:8px 0 0">'+(c.dryRun?'🧪 وضع التجربة: مش هيتبعت فعلاً.':'🔴 هيتبعت فعلاً للعملاء.')+'</p><details><summary>شوف النص كامل</summary><div class="full" dir="auto">'+esc(c.text)+'</div></details><div class="acts"><button class="btn ok" id="cok"'+(c.errors.length?' disabled':'')+'>أكد وابعت</button><button class="btn" id="cno">إلغاء</button></div></div>'):'';
  if(c){$('cok').onclick=function(){this.disabled=true;act('/api/chat/confirm')};$('cno').onclick=function(){act('/api/chat/cancel')}}}
  $('q').textContent=s.pending?s.pending+' رسالة مستنية في الطابور':'';
  var ns=JSON.stringify(s.accounts.map(function(a){return[a.label,a.name,a.cap,a.status==='waiting-for-scan'?a.qr:'',a.code,a.status]}));
  if(ns!==sig.nums&&!focusedIn('nums')){sig.nums=ns;renderNums()}
  s.accounts.forEach(function(a){var u=$('used-'+a.label);if(u)u.textContent=a.used+' من '+a.cap+' النهارده'+(a.queued?' ، '+a.queued+' مستنيين':'');var m=$('mt-'+a.label);if(m)m.style.width=(a.cap?Math.min(100,a.used/a.cap*100):0)+'%'});
  var os=JSON.stringify(s.projects);
  if(os!==sig.offers){sig.offers=os;renderOffers();if($('dlg').open&&cur)openOffer(cur,true)}
  $('log').innerHTML=s.log.map(function(e){return '<li><div class="who" dir="auto">'+esc(e.project||'—')+' ← <span class="ltr">+'+esc(e.to)+'</span>'+(e.name?' ('+esc(e.name)+')':'')+'</div><div class="meta">من '+esc(e.from)+' · '+esc(e.time)+'</div><span class="res '+esc(e.status)+'">'+esc(ST[e.status]||e.status)+'</span>'+(e.error?'<div class="err">'+esc(e.error)+'</div>':'')+'</li>'}).join('')||'<li class="empty" style="display:block">لسه مفيش رسائل اتبعتت.</li>'}
function renderVars(){
  var v=S.variants;
  if(!v){$('vars').innerHTML='';return}
  $('vars').innerHTML='<div class="vhead"><b>النسخ المقترحة</b><button class="btn" id="vmore" style="min-height:40px;font-size:14px">اكتب تاني</button></div>'+v.items.map(function(it){
    return '<div class="vcard" data-v="'+it.n+'"><span class="tag">'+esc(it.n+' · '+it.label)+'</span><div class="vt" dir="auto">'+esc(it.text)+'</div><textarea hidden dir="auto" rows="6">'+esc(it.text)+'</textarea><div class="va"><button class="btn p" data-vpick="'+it.n+'">اختار دي</button><button class="btn" data-vedit="'+it.n+'">عدّل</button></div></div>'}).join('');
  $('vmore').onclick=function(){this.disabled=true;act('/api/variants/more')};
  document.querySelectorAll('[data-vedit]').forEach(function(b){b.onclick=function(){var c=b.closest('.vcard'),ta=c.querySelector('textarea'),vt=c.querySelector('.vt');
    if(ta.hidden){ta.hidden=false;vt.hidden=true;b.textContent='إلغاء التعديل';c.querySelector('[data-vpick]').textContent='اختار النسخة المعدلة';ta.focus()}
    else{ta.hidden=true;vt.hidden=false;b.textContent='عدّل';c.querySelector('[data-vpick]').textContent='اختار دي'}}});
  document.querySelectorAll('[data-vpick]').forEach(function(b){b.onclick=function(){var c=b.closest('.vcard'),ta=c.querySelector('textarea'),edited=!ta.hidden&&ta.value.trim()?ta.value.trim():'';this.disabled=true;act('/api/variants/pick',{n:Number(b.dataset.vpick),text:edited})}})}
async function act(p,b){try{await api(p,b||{})}catch(e){alert(e.message)}poll()}
function renderNums(){
  $('nums').innerHTML=S.accounts.map(function(a){
    var h='<div class="num"><div class="nh"><span class="dot s-'+a.status+'"></span><span class="nm">'+esc(a.name)+'</span><span class="stt">'+esc(a.statusText)+'</span></div>'+(a.number?'<div class="small"><span class="ltr">+'+esc(a.number)+'</span></div>':'')+'<div class="meter"><i id="mt-'+a.label+'"></i></div><div class="small" id="used-'+a.label+'"></div>';
    if(a.status==='waiting-for-scan'){
      h+='<details open><summary>اربط الرقم ده</summary><div class="pairbox"><label style="margin-top:0">رقم واتساب اللي هتربطه (بالكود الدولي)</label><div class="two"><input id="pn-'+a.label+'" inputmode="numeric" dir="ltr" placeholder="201001234567"><button class="btn p" data-pair="'+a.label+'" style="padding:0 8px;font-size:15px">هات الكود</button></div>';
      if(a.code)h+='<div class="code">'+esc(a.code.slice(0,4)+'-'+a.code.slice(4))+'</div><ol class="steps"><li>افتح واتساب على الموبايل ده</li><li>الإعدادات ← الأجهزة المرتبطة ← ربط جهاز</li><li>اختار «الربط برقم الهاتف بدلاً من ذلك»</li><li>اكتب الكود (صالح حوالي دقيقتين)</li></ol>';
      h+='</div>';
      if(a.qr)h+='<details style="margin-top:8px"><summary>أو امسح كود QR (محتاج شاشة تانية)</summary><div style="background:#fff;display:inline-block;border-radius:8px;margin-top:6px">'+a.qr+'</div></details>';
      h+='</details>'}
    if(a.status==='logged-out')h+='<div class="alert" style="margin-top:8px">الرقم اتفصل من الموبايل. <button class="btn" data-reset="'+a.label+'" style="min-height:40px;font-size:14px;margin-top:6px">ابدأ الربط من جديد</button></div>';
    h+='<details><summary>إعدادات الرقم</summary><label>اسم الرقم</label><input id="nm-'+a.label+'" value="'+esc(a.name)+'" maxlength="30" dir="auto"><label>الحد اليومي (عدد الرسائل)</label><input id="cp-'+a.label+'" type="number" inputmode="numeric" min="0" max="500" value="'+a.cap+'"><button class="btn p" data-save="'+a.label+'" style="width:100%;margin-top:10px">حفظ</button></details>';
    return h+'</div>'}).join('');
  document.querySelectorAll('[data-save]').forEach(function(b){b.onclick=function(){var l=b.dataset.save;act('/api/account',{label:l,name:$('nm-'+l).value,cap:Number($('cp-'+l).value)})}});
  document.querySelectorAll('[data-pair]').forEach(function(b){b.onclick=function(){var l=b.dataset.pair;act('/api/pair',{label:l,number:$('pn-'+l).value})}});
  document.querySelectorAll('[data-reset]').forEach(function(b){b.onclick=function(){if(confirm('تمسح الجلسة المحفوظة للرقم ده وتربطه من جديد؟'))act('/api/account/reset',{label:b.dataset.reset})}})}
var cur=null,upMsg='';
function renderOffers(){
  $('offers').innerHTML=S.projects.map(function(p){
    var im=p.images[0]?'<img loading="lazy" alt="" src="/media/'+p.id+'/'+encodeURIComponent(p.images[0])+'">':'🏠';
    return '<button class="tile" data-open="'+esc(p.id)+'"><div class="th">'+im+'</div><div class="tb"><b dir="auto">'+esc(p.name)+'</b><span>'+p.images.length+' صورة'+(p.phrasing?' · نص ثابت':'')+'</span></div></button>'}).join('')+'<button class="tile add" id="newoffer"><span class="plus">+</span>عرض جديد</button>';
  document.querySelectorAll('[data-open]').forEach(function(b){b.onclick=function(){openOffer(b.dataset.open)}});
  $('newoffer').onclick=function(){openOffer(null)}}
function fld(p,k,l,ta){return '<label>'+l+'</label>'+(ta?'<textarea rows="4" dir="auto" data-f="'+k+'">'+esc(p[k]||'')+'</textarea>':'<input dir="auto" data-f="'+k+'" value="'+esc(p[k]||'')+'">')}
function openOffer(id,refresh){
  cur=id;var p=id?S.projects.filter(function(x){return x.id===id})[0]:{};
  if(id&&!p){$('dlg').close();return}
  if(refresh){var box=$('db').querySelector('[data-f]');if(box&&document.activeElement&&$('db').contains(document.activeElement)&&/INPUT|TEXTAREA/.test(document.activeElement.tagName)&&document.activeElement.type!=='file')return}
  $('dt').textContent=id?p.name:'عرض جديد';
  var imgs=id?'<label>الصور</label><div class="thumbs">'+p.images.map(function(f){return '<div class="thumb"><img alt="" src="/media/'+p.id+'/'+encodeURIComponent(f)+'"><button data-rmimg="'+esc(f)+'" aria-label="مسح">✕</button></div>'}).join('')+'</div><label class="btn p upl" for="up">📷 ضيف صور (من الاستوديو أو الكاميرا أو الملفات)</label><input type="file" accept="image/*" multiple id="up" hidden><div class="small" id="upst">'+(upMsg||'لحد 10 صور للعرض. الصور بتتصغر تلقائياً قبل الرفع (الحد الأقصى 5 ميجا للصورة). الصور بتتبعت مع العرض والنص بيبقى هو الكابشن.')+'</div><div class="bar" id="upbar" hidden><i></i></div>':'<p class="small">احفظ العرض الأول وبعدين ضيف الصور.</p>';
  $('db').innerHTML=fld(p,'name','اسم العرض')+imgs+fld(p,'price','السعر')+fld(p,'location','الموقع')+fld(p,'deadline','آخر موعد')+fld(p,'details','تفاصيل',1)+fld(p,'phrasing','نص ثابت يتبعت زي ما هو (اختياري، استخدم {name} لاسم العميل)',1)+'<div class="acts2"><button class="btn p" id="so">حفظ</button>'+(id?'<button class="btn d" id="do">مسح العرض</button>':'')+'</div>';
  if(!$('dlg').open)$('dlg').showModal();
  $('so').onclick=async function(){var body={id:id};$('db').querySelectorAll('[data-f]').forEach(function(e){body[e.dataset.f]=e.value});
    try{await api('/api/project',body);sig.offers='';$('dlg').close()}catch(e){alert(e.message)}poll()};
  if(id){$('do').onclick=function(){if(confirm('تمسح العرض ده وصوره؟')){api('/api/project/delete',{id:id}).then(function(){$('dlg').close();sig.offers='';poll()}).catch(function(e){alert(e.message)})}};
    $('db').querySelectorAll('[data-rmimg]').forEach(function(b){b.onclick=function(){api('/api/project/image/remove',{id:id,file:b.dataset.rmimg}).then(function(){sig.offers='';return poll()}).catch(function(e){alert(e.message)})}});
    $('up').onchange=async function(){var i=this,fs=[].slice.call(i.files),st=$('upst'),bar=$('upbar'),ok=0,left=10-p.images.length;
      if(!fs.length)return;if(fs.length>left){alert('تقدر تضيف '+Math.max(left,0)+' صور بس (الحد الأقصى 10 صور للعرض).');fs=fs.slice(0,Math.max(left,0))}
      bar.hidden=false;i.disabled=true;
      for(var k=0;k<fs.length;k++){st.textContent='بيرفع صورة '+(k+1)+' من '+fs.length+'...';bar.firstChild.style.width=(k/fs.length*100)+'%';
        try{var data=await shrink(fs[k]);await api('/api/project/image',{id:id,mime:'image/jpeg',data:data});ok++}catch(e){alert((fs[k].name||'صورة')+': '+e.message)}}
      bar.firstChild.style.width='100%';upMsg='✅ اترفع '+ok+' من '+fs.length+' صورة.';st.textContent=upMsg;i.disabled=false;i.value='';
      sig.offers='';await poll()}}}
function shrink(file){return new Promise(function(res,rej){var u=URL.createObjectURL(file),im=new Image();
  im.onerror=function(){URL.revokeObjectURL(u);rej(new Error('الملف ده مش صورة أقدر أقراها'))};
  im.onload=function(){var M=1600,w=im.naturalWidth,h=im.naturalHeight,f=Math.min(1,M/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.round(w*f);c.height=Math.round(h*f);
    var x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);
    res(c.toDataURL('image/jpeg',0.85).split(',')[1])};im.src=u})}
$('dx').onclick=function(){$('dlg').close()};$('dlg').addEventListener('close',function(){cur=null;upMsg=''});
$('send').onclick=async function(){var t=$('in').value.trim();if(!t)return;$('send').disabled=true;$('q').textContent='⏳ البوت بيفكر... ممكن ياخد لحد دقيقة';try{var pr=api('/api/chat',{text:t});$('in').value='';await pr}catch(e){alert(e.message)}$('send').disabled=false;poll()};
$('in').addEventListener('keydown',function(e){if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();$('send').click()}});
$('stop').onclick=function(){if(confirm('توقف كل اللي مستني في الطابور؟'))act('/api/stop')};
$('out').onclick=async function(){await api('/api/logout',{}).catch(function(){});location.reload()};
async function poll(){try{S=await api('/api/state');render()}catch(e){}}
poll();setInterval(poll,4000);
</script>`;
