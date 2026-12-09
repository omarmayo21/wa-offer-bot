// The dashboard page (one HTML file, no build step). All text is inserted with textContent or escaped.
export const loginPage = (tok, err = '') => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offer bot</title>
<style>body{font-family:system-ui,sans-serif;max-width:380px;margin:20vh auto;padding:0 1em}input,button{font-size:1.1em;padding:.6em;width:100%;box-sizing:border-box;margin:.3em 0}.e{color:#b00}</style>
<h2>Offer bot</h2>${err ? `<p class="e">${err}</p>` : ''}<form method="post" action="/login?t=${encodeURIComponent(tok)}"><input type="password" name="password" placeholder="Password" autocomplete="current-password" autofocus required><button>Open</button></form>`;

export const appPage = String.raw`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offer bot</title>
<style>
:root{--g:#1a7f37;--r:#b42318;--b:#175cd3;--bg:#f6f7f9}
*{box-sizing:border-box}body{font-family:system-ui,sans-serif;margin:0;background:var(--bg);color:#111}
header{display:flex;justify-content:space-between;align-items:center;padding:.6em 1em;background:#111;color:#fff}
header a{color:#ccc;font-size:.9em;cursor:pointer}
main{max-width:760px;margin:0 auto;padding:.6em}
section{background:#fff;border:1px solid #dde;border-radius:10px;padding:.8em;margin:.7em 0}
h2{font-size:1.05em;margin:.1em 0 .5em}
.banner{padding:.6em .8em;border-radius:8px;margin:.6em 0;display:flex;justify-content:space-between;align-items:center;gap:.5em}
.on{background:#fff4cc;border:1px solid #e0b400}.off{background:#fde7e7;border:1px solid var(--r)}
button{font-size:1em;padding:.5em .9em;border-radius:8px;border:1px solid #bbb;background:#fff;cursor:pointer}
button.p{background:var(--b);color:#fff;border-color:var(--b)}button.ok{background:var(--g);color:#fff;border-color:var(--g)}button.d{color:var(--r)}
input,textarea,select{font-size:1em;padding:.5em;border:1px solid #bbb;border-radius:8px;width:100%;font-family:inherit}
textarea{resize:vertical}
.msg{padding:.5em .7em;border-radius:10px;margin:.3em 0;white-space:pre-wrap;max-width:92%;word-break:break-word}
.you{background:#d9fdd3;margin-left:auto}.bot{background:#eef0f3}
#tr{max-height:45vh;overflow:auto;display:flex;flex-direction:column}
.card{border:2px solid var(--b);border-radius:10px;padding:.7em;margin:.6em 0;background:#f2f7ff}
.card b{display:inline-block;min-width:9em}.card .btns{display:flex;gap:.5em;margin-top:.6em}.card .btns button{flex:1}
.num{border:1px solid #dde;border-radius:8px;padding:.6em;margin:.5em 0}
.pill{display:inline-block;padding:.1em .6em;border-radius:99px;font-size:.85em;color:#fff}
.s-connected{background:var(--g)}.s-waiting-for-scan,.s-logged-out{background:#b54708}.s-connecting,.s-reconnecting{background:#667085}
.row{display:flex;gap:.4em;margin:.3em 0;align-items:center}.row>*{flex:1}.row>button{flex:0 0 auto}
.small{color:#555;font-size:.88em}.code{font-size:1.8em;letter-spacing:.12em;font-weight:700}
table{width:100%;border-collapse:collapse;font-size:.9em}td,th{border-bottom:1px solid #eee;padding:.3em;text-align:start;vertical-align:top}
.st-sent{color:var(--g)}.st-failed,.st-skipped,.st-cancelled{color:var(--r)}.st-dry-run{color:#b54708}
.thumbs img{height:60px;margin:2px;border-radius:4px}.alert{background:#fde7e7;border:1px solid var(--r);padding:.5em;border-radius:8px;margin:.3em 0;font-size:.92em}
details{border:1px solid #dde;border-radius:8px;padding:.4em .6em;margin:.4em 0}summary{cursor:pointer;font-weight:600}
</style>
<header><b>Offer bot</b><a id="out">Log out</a></header>
<main>
<div id="alerts"></div>
<div id="dry" class="banner"></div>
<section><h2>Chat</h2><div id="tr"></div><div id="card"></div>
<div class="row"><textarea id="in" rows="3" dir="auto" placeholder="from B&amp;B send the Murooj offer to these numbers: ..."></textarea></div>
<div class="row"><button class="p" id="send">Send</button><button id="stop" class="d">Stop queue</button><span class="small" id="q"></span></div></section>
<section><h2>Numbers</h2><div id="nums"></div></section>
<section><h2>Offers</h2><div id="offers"></div><button id="newoffer">+ New offer</button></section>
<section><h2>Sent log</h2><div style="overflow:auto"><table id="log"></table></div></section>
</main>
<script>
var $=function(i){return document.getElementById(i)};
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
async function api(path,body){
  var r=await fetch(path,{method:body===undefined?'GET':'POST',headers:{'x-requested-with':'dash','content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
  if(r.status===401){location.reload();throw new Error('login')}
  var j=await r.json().catch(function(){return{}});
  if(!r.ok)throw new Error(j.error||('HTTP '+r.status));
  return j}
var S=null,sig={nums:'',offers:''};
function focusedIn(id){var a=document.activeElement;return a&&$(id).contains(a)&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)}
function render(){
  var s=S;
  $('alerts').innerHTML=s.notices.slice(-3).map(function(n){return '<div class="alert">'+esc(n.text)+'</div>'}).join('');
  var d=$('dry');
  if(s.dryRun){d.className='banner on';d.innerHTML='<span>🧪 <b>TEST MODE is ON.</b> Nothing is really sent.</span><button id="dryb" class="ok">Turn off (send for real)</button>'}
  else{d.className='banner off';d.innerHTML='<span>🔴 <b>LIVE.</b> Messages are really sent.</span><button id="dryb">Back to test mode</button>'}
  $('dryb').onclick=async function(){
    if(s.dryRun&&!confirm('Turn test mode OFF? Confirmed messages will really be sent to clients.'))return;
    await api('/api/dry',{on:!s.dryRun}).catch(function(e){alert(e.message)});poll()};
  var tr=$('tr'),atEnd=tr.scrollTop+tr.clientHeight>=tr.scrollHeight-40;
  tr.innerHTML=s.transcript.map(function(m){return '<div class="msg '+m.who+'" dir="auto">'+esc(m.text)+'</div>'}).join('')||'<div class="small">Say what to send. Example: from My Business send the Murooj offer to 01012345678 name Ahmed</div>';
  if(atEnd)tr.scrollTop=tr.scrollHeight;
  var c=s.card;
  $('card').innerHTML=c?('<div class="card"><div><b>Sending number</b>'+esc(c.account||'?')+(c.number?' (+'+esc(c.number)+')':'')+'</div><div><b>Offer</b>'+esc(c.offer)+'</div><div><b>Recipients</b>'+c.recipients+'</div><div><b>First line</b><span dir="auto">'+esc(c.firstLine)+'</span></div><div><b>Images</b>'+c.images+'</div>'+(c.remainingToday!=null?'<div><b>Left today</b>'+c.remainingToday+'</div>':'')+(c.errors.length?'<div class="alert">'+esc(c.errors.join(' / '))+'</div>':'')+'<div>'+(c.dryRun?'🧪 Test mode: not really sent.':'🔴 Will really send.')+'</div><details><summary>Full text</summary><div class="msg bot" dir="auto">'+esc(c.text)+'</div></details><div class="btns"><button class="ok" id="cok"'+(c.errors.length?' disabled':'')+'>Confirm and send</button><button id="cno">Cancel</button></div></div>'):'';
  if(c){$('cok').onclick=function(){act('/api/chat/confirm')};$('cno').onclick=function(){act('/api/chat/cancel')}}
  $('q').textContent=s.pending?s.pending+' in queue':'';
  // numbers
  var ns=JSON.stringify(s.accounts.map(function(a){return[a.label,a.name,a.cap,a.status==='waiting-for-scan'?a.qr:'',a.code,a.status==='waiting-for-scan']}));
  if(ns!==sig.nums&&!focusedIn('nums')){sig.nums=ns;renderNums()}
  s.accounts.forEach(function(a){var e=$('st-'+a.label);if(e){e.className='pill s-'+a.status;e.textContent=a.statusText}var u=$('used-'+a.label);if(u)u.textContent=a.used+' / '+a.cap+' today'+(a.queued?', '+a.queued+' queued':'')});
  var os=JSON.stringify(s.projects);
  if(os!==sig.offers&&!focusedIn('offers')){sig.offers=os;renderOffers()}
  $('log').innerHTML='<tr><th>Time</th><th>From</th><th>To</th><th>Offer</th><th>Result</th></tr>'+s.log.map(function(e){return '<tr><td>'+esc(e.time)+'</td><td>'+esc(e.from)+'</td><td>+'+esc(e.to)+(e.name?' ('+esc(e.name)+')':'')+'</td><td title="'+esc(e.text)+'">'+esc(e.project||'')+'</td><td class="st-'+esc(e.status)+'">'+esc(e.status)+(e.mode==='dry-run'?' (test)':'')+(e.error?': '+esc(e.error):'')+'</td></tr>'}).join('')}
async function act(p,b){try{await api(p,b||{})}catch(e){alert(e.message)}poll()}
function renderNums(){
  $('nums').innerHTML=S.accounts.map(function(a){
    var h='<div class="num"><div class="row"><b>'+esc(a.name)+'</b>'+(a.number?'<span class="small">+'+esc(a.number)+'</span>':'')+'<span id="st-'+a.label+'" class="pill s-'+a.status+'">'+esc(a.statusText)+'</span></div><div class="small" id="used-'+a.label+'"></div>';
    h+='<div class="row"><input id="nm-'+a.label+'" value="'+esc(a.name)+'" maxlength="30" aria-label="name"><input id="cp-'+a.label+'" type="number" min="0" max="500" value="'+a.cap+'" aria-label="daily cap" style="max-width:6em"><button data-save="'+a.label+'">Save name and cap</button></div>';
    if(a.status==='waiting-for-scan'){
      h+='<details open><summary>Pair this number</summary><div class="row"><input id="pn-'+a.label+'" inputmode="numeric" placeholder="Phone number of this WhatsApp, e.g. 201001234567"><button class="p" data-pair="'+a.label+'">Get 8-digit code</button></div>';
      if(a.code)h+='<p>Code (about 2 minutes): <span class="code">'+esc(a.code.slice(0,4)+'-'+a.code.slice(4))+'</span></p><p class="small">On that phone: WhatsApp, Settings, Linked devices, Link a device, Link with phone number instead, then type the code.</p>';
      if(a.qr)h+='<details><summary>Or scan a QR (needs another screen)</summary><div style="background:#fff;display:inline-block">'+a.qr+'</div></details>';
      h+='</details>'}
    if(a.status==='logged-out')h+='<div class="alert">Removed from the phone. <button data-reset="'+a.label+'">Start pairing again</button></div>';
    return h+'</div>'}).join('');
  document.querySelectorAll('[data-save]').forEach(function(b){b.onclick=function(){var l=b.dataset.save;act('/api/account',{label:l,name:$('nm-'+l).value,cap:Number($('cp-'+l).value)})}});
  document.querySelectorAll('[data-pair]').forEach(function(b){b.onclick=function(){var l=b.dataset.pair;act('/api/pair',{label:l,number:$('pn-'+l).value})}});
  document.querySelectorAll('[data-reset]').forEach(function(b){b.onclick=function(){if(confirm('Delete the saved session for this number and pair again?'))act('/api/account/reset',{label:b.dataset.reset})}})}
function renderOffers(){
  $('offers').innerHTML=S.projects.map(function(p){
    var imgs=p.images.map(function(f){return '<span style="display:inline-block;text-align:center"><img src="/media/'+p.id+'/'+encodeURIComponent(f)+'"><br><a href="#" data-rmimg="'+p.id+'|'+esc(f)+'" class="small">remove</a></span>'}).join('');
    return '<details data-id="'+p.id+'"><summary>'+esc(p.name)+' <span class="small">'+p.images.length+' image(s)'+(p.phrasing?', fixed text':'')+'</span></summary>'+offerForm(p)+'<div class="thumbs">'+imgs+'</div><div class="row"><input type="file" accept="image/*" multiple data-up="'+p.id+'"></div></details>'}).join('')||'<div class="small">No offers yet.</div>';
  bindOffers()}
function offerForm(p){
  var id=p.id||'new';
  function f(k,l,ta){return '<label class="small">'+l+'</label>'+(ta?'<textarea rows="4" dir="auto" data-f="'+k+'">'+esc(p[k]||'')+'</textarea>':'<input dir="auto" data-f="'+k+'" value="'+esc(p[k]||'')+'">')}
  return '<div data-form="'+id+'">'+f('name','Offer name')+f('price','Price')+f('location','Location')+f('deadline','Valid until')+f('details','Details',1)+f('phrasing','Fixed message text (optional, sent exactly; use {name} for the client name)',1)+'<div class="row"><button class="p" data-saveoffer="'+id+'">Save</button>'+(p.id?'<button class="d" data-deloffer="'+p.id+'">Delete offer</button>':'')+'</div></div>'}
function bindOffers(){
  document.querySelectorAll('[data-saveoffer]').forEach(function(b){b.onclick=async function(){
    var box=document.querySelector('[data-form="'+b.dataset.saveoffer+'"]'),body={id:b.dataset.saveoffer==='new'?null:b.dataset.saveoffer};
    box.querySelectorAll('[data-f]').forEach(function(e){body[e.dataset.f]=e.value});
    try{await api('/api/project',body);sig.offers='';var n=$('newform');if(n)n.remove()}catch(e){alert(e.message)}poll()}});
  document.querySelectorAll('[data-deloffer]').forEach(function(b){b.onclick=function(){if(confirm('Delete this offer and its images?'))act('/api/project/delete',{id:b.dataset.deloffer})}});
  document.querySelectorAll('[data-rmimg]').forEach(function(a){a.onclick=function(e){e.preventDefault();var x=a.dataset.rmimg.split('|');act('/api/project/image/remove',{id:x[0],file:x[1]})}});
  document.querySelectorAll('[data-up]').forEach(function(i){i.onchange=async function(){
    for(var k=0;k<i.files.length;k++){var file=i.files[k];var data=await new Promise(function(res){var r=new FileReader();r.onload=function(){res(String(r.result).split(',')[1])};r.readAsDataURL(file)});
      try{await api('/api/project/image',{id:i.dataset.up,mime:file.type||'image/jpeg',data:data})}catch(e){alert(file.name+': '+e.message)}}
    sig.offers='';poll()}})}
$('newoffer').onclick=function(){if($('newform'))return;var d=document.createElement('div');d.id='newform';d.innerHTML=offerForm({});$('offers').appendChild(d);bindOffers()};
$('send').onclick=async function(){var t=$('in').value.trim();if(!t)return;$('send').disabled=true;try{await api('/api/chat',{text:t});$('in').value=''}catch(e){alert(e.message)}$('send').disabled=false;poll()};
$('stop').onclick=function(){if(confirm('Cancel everything still waiting in the queue?'))act('/api/stop')};
$('out').onclick=async function(){await api('/api/logout',{}).catch(function(){});location.reload()};
async function poll(){try{S=await api('/api/state');render()}catch(e){}}
poll();setInterval(poll,4000);
</script>`;
