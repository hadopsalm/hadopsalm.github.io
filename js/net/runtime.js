// Runtime injected at the top of every page that is shown in the sandboxed iframe.
// javascript: links are run by hand because sandboxed frames refuse javascript: navigations.
// It routes links and forms to the parent (the virtual network), stubs alert/confirm/prompt and exposes `vloc`.
const CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'";

export function inject(html, { nonce, vloc, store }) {
  const safe = (s) => JSON.stringify(s).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, '');
  const runtime = `<meta http-equiv="Content-Security-Policy" content="${CSP}"><script>(function(){
var N=${safe(nonce)},P=parent;window.vloc=${safe(vloc)};
function send(t,d){P.postMessage({n:N,t:t,d:d},'*')}
/* localStorage and sessionStorage: a sandboxed frame with an opaque origin has none, so the page gets a stand-in that behaves the same, lives on the phone and tells the host what was written (the Store tool shows it). Nothing is ever sent anywhere. */
var ST=${safe(store || { local: {}, session: {} })};
function mkStore(area){var d=Object.assign({},ST[area]||{}),has=function(k){return Object.prototype.hasOwnProperty.call(d,k)};
var api={getItem:function(k){k=String(k);return has(k)?d[k]:null},setItem:function(k,v){k=String(k);d[k]=String(v);send('store',{a:area,k:k,v:d[k]})},removeItem:function(k){k=String(k);delete d[k];send('store',{a:area,k:k,v:null})},clear:function(){d={};send('store',{a:area,clear:1})},key:function(i){var k=Object.keys(d)[i];return k===undefined?null:k}};
return new Proxy(api,{get:function(t,p){if(p==='length')return Object.keys(d).length;if(typeof p==='string'&&p in t)return t[p];return typeof p==='string'&&has(p)?d[p]:undefined},set:function(t,p,v){api.setItem(p,v);return true},deleteProperty:function(t,p){api.removeItem(p);return true},has:function(t,p){return p in t||has(p)},ownKeys:function(){return Object.keys(d)},getOwnPropertyDescriptor:function(t,p){return has(p)?{value:d[p],enumerable:true,configurable:true,writable:true}:undefined}})}
try{Object.defineProperty(window,'localStorage',{value:mkStore('local'),configurable:true});Object.defineProperty(window,'sessionStorage',{value:mkStore('session'),configurable:true})}catch(x){}
/* touch hygiene inside the level page: no pinch or double-tap zoom (the Lens zooms instead), and the host learns when a text field has focus so its symbol rail can type into it */
var zs=document.createElement('style');zs.textContent='html{touch-action:pan-x pan-y}a,button{-webkit-touch-callout:none}';(document.head||document.documentElement).appendChild(zs);
['gesturestart','gesturechange','gestureend'].forEach(function(t){document.addEventListener(t,function(e){e.preventDefault()},{passive:false})});
function isTxt(el){return !!el&&!el.readOnly&&!el.disabled&&((el.tagName==='INPUT'&&/^(text|search|url|email|tel|password|number|)$/i.test(el.type||''))||el.tagName==='TEXTAREA')}
var last=null;document.addEventListener('focusin',function(e){if(isTxt(e.target)){last=e.target;send('focus',{})}},true);
document.addEventListener('focusout',function(){setTimeout(function(){if(!isTxt(document.activeElement))send('blur',{})},80)},true);
function put(t){var a=document.activeElement;if(!isTxt(a)){a=last;if(!isTxt(a)||!a.isConnected)return;try{a.focus({preventScroll:true})}catch(x){}}var ok=false;try{ok=document.execCommand('insertText',false,t)}catch(x){}if(!ok&&a.setRangeText){var s=a.selectionStart==null?a.value.length:a.selectionStart,e=a.selectionEnd==null?s:a.selectionEnd;a.setRangeText(t,s,e,'end');a.dispatchEvent(new Event('input',{bubbles:true}))}}
window.alert=function(m){send('alert',String(m))};window.confirm=function(m){send('alert',String(m));return true};window.prompt=function(m){send('alert',String(m));return ''};
document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(!a)return;var h=a.getAttribute('href');e.preventDefault();if(/^\\s*javascript:/i.test(h)){var c=h.replace(/^\\s*javascript:/i,'');try{c=decodeURIComponent(c)}catch(x){}try{(0,eval)(c)}catch(x){}return}send('nav',{href:h})},true);
document.addEventListener('submit',function(e){var f=e.target;e.preventDefault();var fd={};try{new FormData(f).forEach(function(v,k){fd[k]=String(v)})}catch(x){}
var s=e.submitter;if(s&&s.name)fd[s.name]=s.value;send('nav',{href:f.getAttribute('action')||'',method:(f.getAttribute('method')||'get').toUpperCase(),form:fd})},true);
window.addEventListener('message',function(e){var m=e.data;if(!m||m.n!==N)return;
if(m.t==='zoom'){document.documentElement.style.zoom=m.v===1?'':m.v}
if(m.t==='insert')put(String(m.v));
if(m.t==='hash'){window.vloc.hash=m.v;window.dispatchEvent(new Event('hashchange'))}
if(m.t==='lantern'){var s=document.getElementById('__lantern');if(m.v&&!s){s=document.createElement('style');s.id='__lantern';s.textContent='*{color:#f0c987!important;-webkit-text-fill-color:#f0c987!important;opacity:1!important;visibility:visible!important;text-shadow:none!important;outline:1px dashed rgba(240,201,135,.45)!important}';(document.head||document.documentElement).append(s)}else if(!m.v&&s)s.remove()}});
function ready(){send('ready',{title:document.title})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready);else ready();
window.addEventListener('load',ready);
})();<\/script>`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + runtime) : runtime + html;
}
