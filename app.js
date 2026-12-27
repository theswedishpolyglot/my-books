{
const $=i=>document.getElementById(i),NONE='–',STEP=100,F=['l','f','g','s','r','k'],MANY=['l','g','s'];
const names=new Intl.DisplayNames(['en'],{type:'language'}),compare=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'}).compare;
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),fold=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
const lang=c=>c&&c!==NONE?names.of(c):'Unknown language';
const val=(b,f)=>f==='r'?['Books','Articles','Text documents'][b.r]:b[f]||NONE;
const label=(f,v)=>f==='l'?lang(v):v===NONE?{f:'Not sorted',g:'No genre yet',s:'No subgenre'}[f]??'None':f==='f'?(v==='fiction'?'Fiction':'Non-fiction'):f==='k'?v.toUpperCase():v;
let books=[],view='all',limit=STEP,hits=[],db=null,ready=false,undoIds=null,undoOn=0,tm,key=null;
// The page itself holds no books and no marks: both are in this private repository, and only the access key opens it.
const OWNER=location.hostname.endsWith('.github.io')?location.hostname.split('.')[0]:location.hostname==='127.0.0.1'?'someone':null,REPO=OWNER+'/library-marks';
const store=new Marks({repo:REPO,key:()=>key,changed:elsewhere=>{ready=true;if(elsewhere)draw();else paint()},status:t=>$('save').textContent=t});
const covers=new Covers({read:path=>store.read(path)});let pictured=false;
const marked=id=>store.on(id),sent=id=>store.sent(id);
let prefs={};try{prefs=JSON.parse(localStorage['library.look']||'{}')}catch{}
const wanted=()=>{const d=new FormData($('filters')),w=Object.fromEntries(d);for(const f of MANY)w[f]=d.getAll(f);return w};
const has=(w,f)=>MANY.includes(f)?w[f].length>0:!!w[f],fits=(w,f,v)=>MANY.includes(f)?w[f].includes(v):w[f]===v;
const keep=()=>{try{localStorage['library.look']=JSON.stringify({...wanted(),v:view})}catch{}};
const inView=b=>view==='on'?marked(b.i):view==='sent'?sent(b.i):!sent(b.i);
const matches=(b,w,x)=>F.every(f=>f===x||!has(w,f)||fits(w,f,val(b,f)))&&w.words.every(t=>b.x.includes(t));
// each list offers only what is left under the other filters, with the number of books
function choices(w,pool){for(const f of F){const n=new Map();for(const b of pool)if(matches(b,w,f))n.set(val(b,f),(n.get(val(b,f))||0)+1);
  for(const v of [w[f]].flat())if(v&&!n.has(v))n.set(v,0);
  const sorted=[...n].sort((a,b)=>(a[0]===NONE)-(b[0]===NONE)||b[1]-a[1]);
  if(MANY.includes(f)){fillMany($(f),sorted.map(([v,c])=>[v,`${label(f,v)} (${c})`]),w[f]);continue}
  $(f).innerHTML='<option value="">Any</option>'+sorted.map(([v,c])=>`<option value="${esc(v)}">${esc(label(f,v))} (${c})</option>`).join('');$(f).value=w[f]||''}}
// a few votes count for less: as if ten others had given 3.8, like in the library page
const score=b=>b.rating?(b.rating*b.raters+38)/(b.raters+10):0;
const SORT={t:(a,b)=>compare(a.t,b.t),a:(a,b)=>compare(a.a||'\uffff',b.a||'\uffff'),y:(a,b)=>b.y-a.y,p:(a,b)=>(a.p||1e9)-(b.p||1e9),b:(a,b)=>score(b)-score(a)||compare(a.t,b.t)};
const row=b=>{const a=b.a.split(/; ?/).filter(Boolean),facts=[a.length>4?a.slice(0,3).join(', ')+' and others':a.join(', '),b.y,lang(b.l),[b.g,b.s].filter(Boolean).join(': '),['','article','text document'][b.r],b.p?(b.k==='epub'?'about ':'')+b.p+' pages':'',b.k.toUpperCase(),b.rating?`★ ${b.rating.toFixed(1)} (${b.raters.toLocaleString('en')})`:'',b.m>=50?Math.round(b.m)+' MB':'',b.o?'scan without text yet':''];
  return `<li><label><input type="checkbox" data-i="${esc(b.i)}"${marked(b.i)?' checked':''}${ready?'':' disabled'}>${pictured?`<span class="cover" data-c="${esc(b.i)}"></span>`:''}<span><span class="title" lang="${esc(b.l)}">${esc(b.t)}${sent(b.i)?'<span class="chip">On phone</span>':''}</span><span class="facts">${esc(facts.filter(Boolean).join(' · '))}</span></span></label></li>`};
function total(){const m=books.filter(b=>marked(b.i)),mb=m.reduce((s,b)=>s+b.m,0);$('sum').textContent=ready?`${m.length.toLocaleString('en')} marked${m.length?', '+(mb>=1000?(mb/1000).toFixed(1)+' GB':Math.max(1,Math.round(mb))+' MB'):''}`:''}
function draw(){const w=wanted();w.words=fold(w.q).split(/\s+/).filter(Boolean);const pool=books.filter(inView);choices(w,pool);
  hits=pool.filter(b=>matches(b,w)).sort(SORT[w.o]);
  $('list').innerHTML=hits.slice(0,limit).map(row).join('');$('list').classList.toggle('pictured',pictured);if(pictured)covers.draw($('list'));$('more').hidden=hits.length<=limit;
  $('n').textContent=hits.length?hits.length.toLocaleString('en')+' found':'';
  const on=F.filter(f=>has(w,f)).length;$('tog').textContent=on?`Filters and sorting (${on} on)`:'Filters and sorting';
  document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===view));
  $('msg').hidden=!!hits.length;$('msg').textContent=pool.length?'Nothing found. Try fewer words or filters.':view==='on'?'No books are marked yet. Tick books under Unread.':'Nothing here yet. Books move here once they have been copied to your phone.';
  bulk();total()}
// A number takes the next ones that are not marked yet, in the order shown, so the same number again takes the ones after them
const some=()=>{const n=Math.floor($('few').value);return view==='all'&&n>0?hits.filter(b=>!marked(b.i)&&!sent(b.i)).slice(0,n):[]};
function bulk(){const w=wanted(),next=some(),on=!next.length&&hits.length&&hits.every(b=>marked(b.i));
  $('howmany').hidden=!ready||!hits.length||view!=='all';
  $('all').hidden=!ready||!hits.length||view==='sent'||(view==='all'&&!next.length&&!w.q.trim()&&!F.some(f=>has(w,f)));$('all').textContent=next.length&&next.length<hits.length?`Mark ${next.length.toLocaleString('en')}`:(on?'Unmark all ':'Mark all ')+hits.length.toLocaleString('en');$('all').dataset.on=on?'':'1'}
function paint(){document.querySelectorAll('#list input').forEach(b=>{b.checked=marked(b.dataset.i);b.disabled=!ready});bulk();total()}
function put(ids,on){store.set(ids,on);paint()}
function say(t,ids,on){$('tt').textContent=t;undoIds=ids;undoOn=on;$('undo').hidden=!ids;$('toast').hidden=false;clearTimeout(tm);tm=setTimeout(()=>$('toast').hidden=true,8000)}
$('list').onchange=e=>{if(e.target.dataset.i)put([e.target.dataset.i],e.target.checked)};
$('few').oninput=bulk;$('few').onkeydown=e=>{if(e.key==='Enter'&&!$('all').hidden)$('all').click()};
$('all').onclick=()=>{const on=!!$('all').dataset.on,next=some(),ids=(next.length?next:hits.filter(b=>marked(b.i)!==on)).map(b=>b.i);put(ids,on);say(`${ids.length.toLocaleString('en')} ${on?'marked':'unmarked'}`,ids,!on)};
$('undo').onclick=()=>{put(undoIds,undoOn);$('toast').hidden=true;if(view==='on')draw()};
$('more').onclick=()=>{limit+=STEP;draw()};
$('tog').onclick=()=>$('tog').setAttribute('aria-expanded',$('row').classList.toggle('open'));
const fresh=()=>{limit=STEP;draw();keep()};
document.querySelector('nav').onclick=e=>{const b=e.target.closest('button');if(b){view=b.dataset.v;fresh()}};
let qt;$('q').oninput=()=>{clearTimeout(qt);qt=setTimeout(fresh,120)};
$('row').onchange=fresh;$('filters').onsubmit=e=>{e.preventDefault();$('q').blur()};
$('filters').onreset=()=>setTimeout(()=>{for(const f of F)if(MANY.includes(f))fillMany($(f),[],[]);else $(f).value='';fresh()});
$('forget').onclick=async()=>{if($('forget').dataset.sure){await Covers.forget();for(const k of['key','marks','unsaved','books','look','covers'])localStorage.removeItem('library.'+k);location.reload()}else{$('forget').dataset.sure=1;$('forget').textContent=store.waiting()?'Some marks are not saved yet. Tap again to remove the key anyway':'Tap again to remove the key'}};
async function open(){
  const answer=await store.read('books.json');
  if(!answer.ok){const why=answer.status===401?'GitHub does not accept this key. It may be mistyped, expired or removed.':answer.status===404||answer.status===403?'This key cannot open the library. Check that it has access to library-marks.':'GitHub cannot be reached. Check the connection and try again.';
    if(answer.status||!localStorage['library.books']){$('bad').textContent=why;$('setup').hidden=false;$('lib').hidden=$('nav').hidden=$('foot').hidden=true;return false}}
  let text=answer.ok?await answer.text():localStorage['library.books']; // without a connection: the list as it was last time
  if(answer.ok)try{localStorage['library.books']=text}catch{}
  books=JSON.parse(text);for(const b of books)b.x=fold([b.t,b.a,b.g,b.s].join(' '));
  $('setup').hidden=true;$('lib').hidden=$('nav').hidden=$('foot').hidden=false;
  view=['all','on','sent'].includes(prefs.v)?prefs.v:'all';$('q').value=prefs.q||'';if(SORT[prefs.o])$('o').value=prefs.o;
  for(const f of F)if(MANY.includes(f)){const v=[prefs[f]||[]].flat();fillMany($(f),v.map(x=>[x,x]),v)}else if(prefs[f])$(f).innerHTML=`<option value="${esc(prefs[f])}" selected></option>`;
  ready=true;draw();store.sync();covers.open().then(some=>{if(some&&!pictured){pictured=true;draw()}});return true}
$('setup').onsubmit=async e=>{e.preventDefault();key=$('key').value.trim();$('bad').textContent='';if(!key)return;if(await open()){localStorage['library.key']=key;$('key').value='';$('forget').hidden=false}};
document.addEventListener('visibilitychange',()=>{if(!$('lib').hidden)store.sync()});
addEventListener('online',()=>{if(!$('lib').hidden)store.sync()});
key=localStorage['library.key']||null;$('forget').hidden=!key;
if(!OWNER){$('forget').hidden=false;$('msg').textContent=''}else if(key)open();else $('setup').hidden=false;
}
