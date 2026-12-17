// Bangla News Update — zero-dependency Node server, demo design port
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 8080;
const CATS = ['সর্বশেষ','বাংলাদেশ','রাজনীতি','আন্তর্জাতিক','অর্থ-বাণিজ্য','বিনোদন','খেলা'];
const esc = s => String(s??'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const articles = () => { try { return JSON.parse(fs.readFileSync(path.join(__dirname,'data/articles.json'),'utf8')).sort((a,b)=>new Date(b.published)-new Date(a.published)); } catch { return []; } };
const bnDate = d => new Date(d).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka',day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit'});
const adsCfg = () => { try { return JSON.parse(fs.readFileSync(path.join(__dirname,'data/ads.json'),'utf8')); } catch { return {}; } };
let nativeUsed=false;
// Large in-content slots (Adnan 17 Dec evening: denser + bigger banners):
// native/large/inArticle/banner in-content kinds all use the responsive
// native creative in a 300x250 box (see .ad-large CSS) instead of the
// small 320x50 repeat banner. Masthead topBanner and popup unchanged.
const adSlot = (kind='inArticle', cls='') => { const cfg=adsCfg(); let code=cfg[kind]||'';
  const large=['native','large','inArticle','banner'].includes(kind);
  if(large) code=cfg.inArticle||code;
  return `<div class="ad-slot ${large?'ad-large':''} ${cls}" data-ad-slot="${kind}"${large?' data-ad-size="300x250"':''}><span class="ad-tag">বিজ্ঞাপন</span><template class="ad-tpl">${code}</template></div>`; };
// Article body with a LARGE ad every ~3-4 lines (Adnan, 17 Dec 2026
// evening: "আরো ঘন ও বড় ব্যানার লাগবে", superseding 5-6 lines).
// ~30 chars = 1 mobile line, so insert a 300x250 native slot after
// every ~105 chars of text. Long sentences are clause/word split so
// a single sentence cannot stretch the gap. Slots stay in <template>
// and load lazy after window load (see JS initAds); empty slots
// collapse to 1px via .ad-slot CSS, so load/scroll are never blocked.
const bodyWithAds = (paras=[]) => {
  const segs=[];
  for(const p of paras){
    const sentences=String(p).match(/[^।?!]+[।?!]+["'’”)]*\s*|[^।?!]+$/g)||[String(p)];
    const parts=[];
    for(const sent of sentences){
      // clause-split, then hard word-split anything still >120 chars
      for(const clause of sent.split(/(?<=[,;:])\s+/)){
        let rest=clause.trim();
        while(rest.length>120){ let cut=rest.lastIndexOf(' ',115); if(cut<60)cut=115;
          parts.push(rest.slice(0,cut).trim()); rest=rest.slice(cut).trim(); }
        if(rest)parts.push(rest);
      }
    }
    parts.forEach((s,i)=>segs.push({t:s.trim(),end:i===parts.length-1}));
  }
  let html='',buf='',chars=0,slot=0;
  const flush=()=>{ if(buf){html+=`<p>${esc(buf)}</p>`;buf='';} };
  segs.forEach((s,i)=>{
    buf+=s.t+' '; chars+=s.t.length;
    if(s.end) flush();
    const remaining=segs.slice(i+1).reduce((n,x)=>n+x.t.length,0);
    if(chars>=105 && remaining>=40){
      flush();
      html+=adSlot('large','in-body');
      slot++; chars=0;
    }
  });
  flush();
  return html;
};
// photo panel: article image if present else designed gradient panel with category
const hues={'বাংলাদেশ':['#0b6e4f','#083b2a'],'রাজনীতি':['#7a1020','#3d0810'],'আন্তর্জাতিক':['#144a7a','#0a2742'],'অর্থ-বাণিজ্য':['#8a5a00','#4a2f00'],'বিনোদন':['#6a1b7a','#380d42'],'খেলা':['#0d6e2e','#064018']};
const thumb=(a,cls='',eager=false)=>{ if(a.image) return `<img class="ph ${cls}" src="${esc(a.image)}" alt="${esc(a.headline)}" ${eager?'loading="eager" fetchpriority="high"':'loading="lazy"'} decoding="async">`;
 const [c1,c2]=hues[a.category]||['#d92323','#7a0d12'];
 return `<div class="ph ph-grad ${cls}" style="background:linear-gradient(135deg,${c1},${c2})"><span class="ph-cat">${esc(a.category)}</span><span class="ph-logo">BNU</span></div>`; };

const CSS=`
:root{--red:#d92323;--red-dark:#b31217;--ink:#16181d;--muted:#5b6068;--line:#e6e7ea;--bg:#fff;--soft:#f6f6f7}
*{box-sizing:border-box}
html,body{width:100%;max-width:100%;overflow-x:clip}
@supports not (overflow:clip){html,body{overflow-x:hidden}}
body{margin:0;position:relative;font-family:'Hind Siliguri','Noto Sans Bengali',sans-serif;background:var(--bg);color:var(--ink);-webkit-font-smoothing:antialiased}
img,iframe,video,table{max-width:100%}
a{color:inherit;text-decoration:none}a:hover{color:var(--red-dark)}
.wrap{width:100%;max-width:1240px;margin:auto;padding:0 16px}
.topbar,nav,.ticker,footer{width:100%;max-width:100%}
.topbar{background:#111;color:#eee;font-size:.82rem;padding:8px 0}
.topbar .wrap{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.live-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--red);margin-right:6px;animation:pulse 1.4s infinite}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.25}}
.masthead{display:flex;align-items:center;gap:28px;padding:14px 16px 10px}
.logo-row{display:flex;align-items:center;gap:12px}
.logo-row img{height:64px;width:64px;border-radius:50%;object-fit:cover}
.logo{font-family:'Noto Serif Bengali',serif;font-weight:800;font-size:2.25rem;line-height:1.1;color:var(--ink)}
.logo span{color:var(--red)}
.tagline{font-size:.78rem;color:var(--muted)}
.mast-ad{flex:1;min-width:0}
nav{background:var(--red);position:sticky;top:0;z-index:50;box-shadow:0 2px 8px rgba(0,0,0,.18)}
nav .in{width:100%;max-width:1240px;margin:auto;padding:0 16px;display:flex;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;-webkit-overflow-scrolling:touch}
nav .in::-webkit-scrollbar{display:none}
nav a{color:#fff;padding:10px 14px;font-weight:600;font-size:1rem;white-space:nowrap;border-bottom:3px solid transparent}
nav a:hover,nav a.active{background:var(--red-dark);color:#fff;border-bottom-color:#fff}
.hero>*,.cards>*,.vids>*,.art-grid>*{min-width:0}
.ticker{display:flex;align-items:stretch;border-bottom:1px solid var(--line);overflow:hidden;background:#fff;position:relative}
.ticker .lab{background:#16181d;color:#fff;font-weight:700;padding:7px 14px;white-space:nowrap;flex:0 0 auto;position:relative;z-index:2;display:flex;align-items:center}
.ticker .view{flex:1 1 auto;min-width:0;overflow:hidden;display:flex;position:relative;z-index:1;background:#fff}
.ticker .track{display:flex;align-items:center;gap:34px;padding-left:20px;white-space:nowrap;animation:tick 46s linear infinite;font-weight:500;flex:0 0 auto}
.ticker:hover .track,body.tab-hidden .ticker .track,body.tab-hidden .live-dot{animation-play-state:paused}
.ticker .track b{color:var(--red)}
@keyframes tick{from{transform:translateX(0)}to{transform:translateX(-50%)}}
.hero{display:grid;grid-template-columns:minmax(0,1.9fr) minmax(0,1fr) 320px;gap:26px;padding:24px 0}
.ph{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:8px;display:block}
.ph-grad{position:relative;display:flex;align-items:center;justify-content:center;color:#fff;overflow:hidden}
.ph-grad:before{content:'';position:absolute;width:70%;height:140%;border-radius:50%;background:rgba(255,255,255,.09);right:-25%;top:-30%}
.ph-cat{position:absolute;top:12px;left:12px;background:var(--red);color:#fff;font-weight:700;font-size:.82rem;padding:3px 10px;border-radius:3px;z-index:2}
.ph-logo{font-family:'Noto Serif Bengali',serif;font-weight:800;font-size:3rem;letter-spacing:2px;opacity:.92}
.cat{color:var(--red);font-weight:700;font-size:.82rem;margin-top:10px}
.lead h1{font-family:'Noto Serif Bengali',serif;font-size:2.05rem;font-weight:800;line-height:1.32;margin:6px 0}
.lead .sum{font-size:1.02rem;color:#333;line-height:1.7}
.meta{color:var(--muted);font-size:.82rem;margin-top:6px}
.side-item{display:flex;gap:12px;padding:12px 0;border-bottom:1px solid var(--line)}
.side-item .ph{width:104px;height:72px;aspect-ratio:auto;flex:none;border-radius:6px}
.side-item .ph-logo{font-size:1.1rem}.side-item .ph-cat{display:none}
.side-item h3{margin:2px 0;font-size:1rem;font-weight:600;line-height:1.5}
.side-item .cat{margin-top:0}
.rail{border:1px solid var(--line);border-radius:8px;overflow:hidden}
.tabs{display:flex}.tabs button{flex:1;padding:11px;border:none;background:var(--soft);font-family:inherit;font-weight:700;font-size:.95rem;cursor:pointer;color:var(--muted)}
.tabs button.on{background:#fff;color:var(--red);box-shadow:inset 0 -3px 0 var(--red)}
.rail ol{list-style:none;margin:0;padding:4px 16px;counter-reset:r}
.rail li{display:flex;gap:12px;padding:11px 0;border-bottom:1px solid var(--line);align-items:flex-start}
.rail li:last-child{border-bottom:none}
.rail li:before{counter-increment:r;content:counter(r,bengali);font-family:'Noto Serif Bengali',serif;font-weight:800;font-size:1.5rem;color:#d8dade;line-height:1.1}
.rail li a{font-weight:600;line-height:1.5}
.sec{margin:30px 0}
.sec-head{display:flex;align-items:center;gap:10px;border-bottom:2px solid var(--ink);padding-bottom:8px;margin-bottom:18px}
.sec-head:before{content:'';width:10px;height:22px;background:var(--red)}
.sec-head h2{font-family:'Noto Serif Bengali',serif;font-size:1.45rem;font-weight:800;margin:0}
.sec-head .more{margin-left:auto;color:var(--red);font-weight:700;font-size:.9rem}
.cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:22px}
.card .ph{aspect-ratio:16/10}
.card h3{font-size:1.06rem;font-weight:600;line-height:1.55;margin:6px 0}
.card p{color:var(--muted);font-size:.9rem;line-height:1.65;margin:4px 0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.video-strip{background:#111318;border-radius:10px;padding:20px;margin:30px 0;color:#fff}
.video-strip .sec-head{border-bottom-color:#333}.video-strip h2{color:#fff}
.vids{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:20px}
.vid .thumb{position:relative}.vid .ph{aspect-ratio:16/9}
.play{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
.play i{width:52px;height:52px;border-radius:50%;background:var(--red);color:#fff;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:20px}
.vid h3{color:#fff;font-size:1rem;line-height:1.55;margin:8px 0}
.ad-slot{position:relative;text-align:center;margin:0 auto;max-width:100%;min-height:1px;overflow:hidden}
.ad-slot.filled{height:auto;margin:14px auto;overflow:visible}
.ad-tag{display:none;position:absolute;top:0;left:0;background:rgba(0,0,0,.65);color:#fff;font-size:.68rem;padding:2px 7px;z-index:3;border-radius:0 0 4px 0}
.ad-slot.filled .ad-tag{display:block}
.ad-slot iframe,.ad-slot ins,.ad-slot img{max-width:100%!important}
.ad-slot.ad-large{width:min(300px,100%)}
.ad-slot.ad-large.filled{min-height:250px;display:flex;align-items:center;justify-content:center;margin:18px auto;background:#f7f7f7;border-radius:6px}
.ad-slot.ad-large>div{width:100%}
.ad-slot.in-body{clear:both}
.art-grid{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:34px;padding:24px 0}
.art h1{font-family:'Noto Serif Bengali',serif;font-size:2.15rem;font-weight:800;line-height:1.35;margin:8px 0}
.standfirst{font-size:1.12rem;line-height:1.75;color:#333;font-weight:500}
.byline{display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:10px 0;margin:14px 0;flex-wrap:wrap;gap:10px}
.byline .meta{margin:0}
.share a{display:inline-block;border:1px solid var(--line);border-radius:20px;padding:4px 13px;font-size:.85rem;font-weight:600;margin-left:6px}
.share a:hover{background:var(--red);color:#fff;border-color:var(--red)}
.art .body p{font-size:1.09rem;line-height:1.95;margin:16px 0}
.caption{color:var(--muted);font-size:.82rem;margin-top:6px}
.tags{margin:20px 0}.tags a{display:inline-block;background:var(--soft);border-radius:4px;padding:5px 12px;margin:0 6px 8px 0;font-size:.88rem;font-weight:600}
.rail-sticky{position:sticky;top:64px}
.back{display:inline-block;border:1px solid var(--line);border-radius:20px;padding:6px 16px;font-weight:600;margin-top:18px}
.back:hover{background:var(--red);color:#fff}
footer{background:#111318;color:#bbb;padding:36px 0 110px;margin-top:44px}
footer .logo{color:#fff;font-size:1.7rem}
footer nav2{display:block}
footer .fnav{display:flex;gap:18px;flex-wrap:wrap;margin:16px 0}
footer .fnav a{color:#ddd;font-weight:600}
#popup{touch-action:pan-y;position:fixed;bottom:96px;width:min(300px,78vw);height:min(250px,65vw);border-radius:12px;box-shadow:0 12px 36px rgba(0,0,0,.4);z-index:999;display:none;overflow:hidden;background:#fff;color:#fff}
#popup .x{position:absolute;top:6px;right:6px;width:32px;height:32px;border-radius:50%;border:none;background:rgba(0,0,0,.45);color:#fff;font-size:15px;cursor:pointer;z-index:10}
#popup .ad-slot{position:absolute;inset:0;margin:0;min-height:0;height:auto;touch-action:pan-y}
#popup .ad-slot.filled{margin:0;background:#fff;display:flex;align-items:center;justify-content:center}
#popup .ad-slot iframe{width:100%;height:100%;border:0}
.ad-frame{border:0;display:block;margin:0 auto;max-width:100%;background:transparent}
.vid video{width:100%;aspect-ratio:16/9;display:block;border-radius:8px;background:#000;object-fit:cover}
@media(max-width:1020px){.hero{grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)}.rail-col{grid-column:1/-1}.cards,.vids{grid-template-columns:repeat(2,minmax(0,1fr))}.art-grid{grid-template-columns:1fr}.rail-sticky{position:static}}
@media(max-width:640px){.masthead{flex-direction:column;align-items:flex-start;gap:10px}.logo{font-size:1.55rem}.logo-row img{height:48px;width:48px}.hero{grid-template-columns:1fr}.lead h1{font-size:1.55rem}.art h1{font-size:1.6rem}
.cards{grid-template-columns:1fr}.card{display:flex;gap:12px;border-bottom:1px solid var(--line);padding-bottom:14px}.card .ph{width:128px;height:86px;aspect-ratio:auto;flex:none}.card p{display:none}.card .ph-logo{font-size:1.2rem}
.vids{grid-template-columns:repeat(2,minmax(0,1fr))}#popup{width:min(300px,78vw);height:min(250px,65vw);bottom:20px}.mast-ad{width:100%}.masthead{width:100%}#popup .x{width:28px;height:28px}nav a{font-size:.92rem;padding:9px 11px}}
@media(prefers-reduced-motion:reduce){.ticker .track,.live-dot{animation:none}}
`;
const JS=`
// Ads/popup start ONLY after window load, so ad scripts can never
// delay or block the load event, scrolling, or first paint. (17 Dec fix:
// initAds() used to run during parse; IntersectionObserver fired at once
// and injected 5x Adsterra scripts + iframes before load, so load/network
// never settled on slow mobile connections.)
function afterLoad(fn,delay){var run=function(){setTimeout(fn,delay||0);};
 if(document.readyState==='complete')run();
 else window.addEventListener('load',run,{once:true});}
// NO timed fallback: injecting an ad script before load fires delays the
// load event itself, which is exactly the hang Adnan reported 17 Dec.
document.addEventListener('visibilitychange',function(){
 document.body.classList.toggle('tab-hidden',document.hidden);});
// Each ad slot runs in its OWN iframe (srcdoc isolation). Adsterra warns
// the same Native code more than once per page conflicts (duplicate
// container id) — that left the popup and most in-article slots empty
// (Adnan report 17 Dec). Isolated frames give every slot its own
// document/container/atOptions, so top, in-article and popup can all fill.
var adQueue=[],adBusy=false;
function pumpAds(){if(adBusy||!adQueue.length)return;adBusy=true;var slot=adQueue.shift();
 var tpl=slot.querySelector('template.ad-tpl');
 if(!tpl){adBusy=false;return pumpAds();}
 var code=tpl.innerHTML;tpl.remove();
 var large=slot.classList.contains('ad-large')||!!slot.closest('#popup');
 var f=document.createElement('iframe');f.className='ad-frame';f.title='বিজ্ঞাপন';
 f.setAttribute('scrolling','no');f.width=large?300:320;f.height=large?250:50;
 f.style.width=(large?300:320)+'px';f.style.height=(large?250:50)+'px';
 f.srcdoc='<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;overflow:hidden;background:transparent;font-family:sans-serif}img,iframe,ins{max-width:100%!important}</style></head><body>'+code+'</body></html>';
 slot.appendChild(f);watchSlot(slot);
 setTimeout(function(){adBusy=false;pumpAds();},700);}
function queueAd(slot){if(!slot||slot.dataset.adLoaded)return;slot.dataset.adLoaded='1';
 adQueue.push(slot);pumpAds();}
function slotFilled(s){var f=s.querySelector('iframe.ad-frame');if(!f)return false;
 try{var d=f.contentDocument;if(!d||!d.body)return false;
  var els=d.body.querySelectorAll('img,iframe,ins,a,video');
  for(var i=0;i<els.length;i++){var r=els[i].getBoundingClientRect();
   if(r.width>40&&r.height>20)return true;}
  return d.body.innerText.trim().length>12;}catch(e){return false;}}
function watchSlot(s){var tries=0;
 (function check(){if(slotFilled(s)){s.classList.add('filled');return;}
  if(++tries<40)setTimeout(check,500);})();}
function initAds(){var slots=[].slice.call(document.querySelectorAll('.ad-slot'));
 if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){
   if(e.isIntersecting){io.unobserve(e.target);queueAd(e.target);}});},{rootMargin:'300px 0px'});
  slots.forEach(function(s){if(!s.closest('#popup'))io.observe(s);});}
 else slots.forEach(function(s){if(!s.closest('#popup'))queueAd(s);});
 // popup ad loads first, ahead of the show timer
 var pp=document.querySelector('#popup .ad-slot');if(pp)queueAd(pp);
}
afterLoad(initAds,500);
// Gift / Social Bar: append the script directly to <body> after load.
// (InnerHTML template cloning could leave it inert; Adnan wants the gift
// popup kept — 17 Dec.) Adsterra may still frequency-cap how often the
// gift actually appears for a given visitor.
afterLoad(function(){if(window.__bnuSocial)return;window.__bnuSocial=1;
 var t=document.querySelector('template.social-tpl');if(!t)return;
 var holder=document.createElement('div');holder.innerHTML=t.innerHTML;t.remove();
 [].slice.call(holder.querySelectorAll('script')).forEach(function(o){
  var sc=document.createElement('script');
  for(var j=0;j<o.attributes.length;j++)sc.setAttribute(o.attributes[j].name,o.attributes[j].value);
  sc.async=true;sc.textContent=o.textContent;document.body.appendChild(sc);});},1200);
// tabs
document.querySelectorAll('.tabs').forEach(function(t){t.querySelectorAll('button').forEach(function(b){b.onclick=function(){
 t.querySelectorAll('button').forEach(x=>x.classList.remove('on'));b.classList.add('on');
 var box=t.parentElement;box.querySelectorAll('ol').forEach(o=>o.style.display=o.dataset.tab===b.dataset.tab?'block':'none');};});});
// popup: starts after load; 12s show, 10s gap, alternate sides, instant X, no bars
afterLoad(function(){var side='right';try{side=localStorage.getItem('bnu-side')==='left'?'right':'left';localStorage.setItem('bnu-side',side);}catch(e){}
var p=document.getElementById('popup');if(!p)return;var timer=null;
function show(){var slot=p.querySelector('.ad-slot');queueAd(slot);
 // Big ad only: never show an empty box or any house/promo card.
 // If Adsterra has not filled yet, stay hidden and retry next cycle.
 if(!slot.classList.contains('filled')&&!slotFilled(slot)){clearTimeout(timer);timer=setTimeout(show,10000);return;}
 slot.classList.add('filled');
 p.style.left=side==='left'?'14px':'auto';p.style.right=side==='right'?'14px':'auto';p.style.display='block';clearTimeout(timer);timer=setTimeout(hide,12000);}
function hide(){if(p.style.display==='none')return;p.style.display='none';side=side==='left'?'right':'left';clearTimeout(timer);timer=setTimeout(show,10000);}
p.querySelector('.x').onclick=hide;timer=setTimeout(show,6000);},0);
`;
function layout(title,desc,main,arts,active='সর্বশেষ',og='/banner.jpg'){
 const today=new Date().toLocaleDateString('bn-BD',{timeZone:'Asia/Dhaka',weekday:'long',day:'numeric',month:'long',year:'numeric'});
 const tick=arts.slice(0,6).map(a=>`<a href="/news/${esc(a.id)}/"><b>●</b> ${esc(a.headline)}</a>`).join('');
 return `<!DOCTYPE html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(og)}">
<link rel="icon" href="/logo.png"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&family=Noto+Serif+Bengali:wght@700;800&display=swap" rel="stylesheet" media="print" onload="this.media='all'"><noscript><link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&family=Noto+Serif+Bengali:wght@700;800&display=swap" rel="stylesheet"></noscript><style>${CSS}</style></head><body>
<div class="topbar"><div class="wrap"><span>${today}</span><span><span class="live-dot"></span>আজকের খবর</span></div></div>
<header class="wrap masthead"><div class="logo-row"><a href="/"><img src="/logo.png" alt="Bangla News Update" width="64" height="64" fetchpriority="high"></a>
<div><div class="logo"><a href="/">Bangla News <span>Update</span></a></div><div class="tagline">বাংলা খবর, সবার আগে — সারাদেশের সর্বশেষ সংবাদ</div></div></div>
<div class="mast-ad">${adSlot('topBanner')}</div></header>
<nav><div class="in">${CATS.map(c=>`<a class="${c===active?'active':''}" href="/category/${encodeURIComponent(c)}/">${c}</a>`).join('')}</div></nav>
<div class="ticker"><span class="lab">সর্বশেষ</span><div class="view"><div class="track">${tick}${tick}</div></div></div>
<main class="wrap">${main}</main>
<footer><div class="wrap"><div class="logo">Bangla News <span>Update</span></div>
<p style="max-width:640px;line-height:1.8">সারাদেশের সর্বশেষ বাংলা খবর, ব্রেকিং নিউজ ও আপডেট সবার আগে। বাংলাদেশ ও বিশ্বের খবর প্রতিদিন।</p>
<div class="fnav">${CATS.map(c=>`<a href="/category/${encodeURIComponent(c)}/">${c}</a>`).join('')}<a href="https://www.facebook.com/bnu.banglanewsupdate">ফেসবুক পেজ</a></div>
<div>© ${new Date().toLocaleDateString('bn-BD',{year:'numeric'})} Bangla News Update · সম্পাদক: আদনান হাসান</div></div></footer>
<div id="popup"><button class="x" aria-label="বন্ধ করুন">✕</button>${adSlot('popup')}</div>
${adsCfg().socialBar?`<template class="social-tpl">${adsCfg().socialBar}</template>`:''}<script>${JS}</script></body></html>`;}
const rail=(arts)=>`<div class="rail"><div class="tabs"><button class="on" data-tab="latest">সর্বশেষ</button><button data-tab="most">সর্বাধিক পঠিত</button></div>
<ol data-tab="latest">${arts.slice(0,6).map(a=>`<li><a href="/news/${esc(a.id)}/">${esc(a.headline)}</a></li>`).join('')}</ol>
<ol data-tab="most" style="display:none">${[...arts].reverse().slice(0,6).map(a=>`<li><a href="/news/${esc(a.id)}/">${esc(a.headline)}</a></li>`).join('')}</ol></div>`;
const card=a=>`<div class="card"><a href="/news/${esc(a.id)}/">${thumb(a)}</a><div><div class="cat">${esc(a.category)}</div>
<h3><a href="/news/${esc(a.id)}/">${esc(a.headline)}</a></h3><p>${esc(a.summary)}</p><div class="meta">${bnDate(a.published)}</div></div></div>`;
const section=(cat,arts)=>{const items=arts.filter(a=>a.category===cat);if(!items.length)return'';
 return `<section class="sec"><div class="sec-head"><h2>${cat}</h2><a class="more" href="/category/${encodeURIComponent(cat)}/">সব খবর →</a></div>
<div class="cards">${items.slice(0,4).map(card).join('')}</div>${adSlot('large','section-ad')}</section>`;};
function home(arts){
 const [lead,...rest]=arts;
 let main=`<div class="hero"><section class="lead"><a href="/news/${esc(lead.id)}/">${thumb(lead,'',true)}</a>
<div class="cat">${esc(lead.category)}</div><h1><a href="/news/${esc(lead.id)}/">${esc(lead.headline)}</a></h1>
<p class="sum">${esc(lead.summary)}</p><div class="meta">${bnDate(lead.published)} · সূত্র: ${esc(lead.source||'')}</div></section>
<section>${rest.slice(0,4).map(a=>`<div class="side-item"><a href="/news/${esc(a.id)}/">${thumb(a)}</a><div><div class="cat">${esc(a.category)}</div><h3><a href="/news/${esc(a.id)}/">${esc(a.headline)}</a></h3></div></div>`).join('')}</section>
<aside class="rail-col">${rail(arts)}${adSlot('large')}</aside></div>${adSlot('large','home-ad')}`;
 main+=section('বাংলাদেশ',arts);
 // Real video only: embed an actual posted news video; other cards are
 // plain article links with NO fake play button (Adnan report 17 Dec).
 const vidArt=arts.find(a=>a.video)||arts.find(a=>a.id==='nahid-rana-ipl-record');
 const vidSrc=vidArt?(vidArt.video||'/videos/nahid-rana.mp4'):'';
 const vidCards=arts.filter(a=>!vidArt||a.id!==vidArt.id).slice(0,3)
  .map(a=>`<div class="vid"><a href="/news/${esc(a.id)}/"><div class="thumb">${thumb(a)}</div><h3>${esc(a.headline)}</h3></a></div>`).join('');
 main+=`<section class="video-strip"><div class="sec-head"><h2>ভিডিও</h2><a class="more" href="https://www.facebook.com/bnu.banglanewsupdate/reels">সব ভিডিও →</a></div>
<div class="vids">${vidArt?`<div class="vid"><video controls preload="none" playsinline poster="${esc(vidArt.image||'')}" src="${esc(vidSrc)}"></video><h3><a href="/news/${esc(vidArt.id)}/">${esc(vidArt.headline)}</a></h3></div>`:''}${vidCards}</div></section>`;
 main+=section('রাজনীতি',arts)+section('অর্থ-বাণিজ্য',arts)+section('আন্তর্জাতিক',arts)+section('খেলা',arts)+section('বিনোদন',arts);
 // any category with items not covered above still shows via category pages; ensure all articles reachable
 return layout('Bangla News Update | বাংলা খবর — আজকের সর্বশেষ সংবাদ ও ব্রেকিং নিউজ','Bangla News Update — সারাদেশের সর্বশেষ বাংলা খবর, ব্রেকিং নিউজ, আজকের খবর, বাংলাদেশ ও বিশ্বের সংবাদ সবার আগে।',main,arts);}
function articlePage(a,arts){
 const body=bodyWithAds(a.body);
 const related=arts.filter(x=>x.id!==a.id).slice(0,4);
 const main=`<a class="back" href="/">← হোমপেজে ফিরুন</a><div class="art-grid"><article class="art">
<div class="cat">${esc(a.category)}</div><h1>${esc(a.headline)}</h1><p class="standfirst">${esc(a.summary)}</p>
<div class="byline"><span class="meta">Bangla News Update ডেস্ক · ${bnDate(a.published)}</span>
<span class="share"><a href="https://www.facebook.com/sharer/sharer.php?u=" onclick="this.href+=encodeURIComponent(location.href)" target="_blank" rel="noopener">ফেসবুকে শেয়ার</a><a href="#" onclick="navigator.clipboard&&navigator.clipboard.writeText(location.href);return false">লিংক কপি</a></span></div>
${thumb(a,'',true)}<div class="caption">${esc(a.headline)} — ছবি: সংগৃহীত</div>
${adSlot('large','pre-body')}<div class="body">${body}</div>${adSlot('large','post-body')}
<p class="meta">সূত্র: ${esc(a.source||'')}</p>
<div class="tags"><a href="/category/${encodeURIComponent(a.category)}/">${esc(a.category)}</a><a href="/">বাংলা খবর</a><a href="/">আজকের খবর</a><a href="/">ব্রেকিং নিউজ</a></div>
<section class="sec"><div class="sec-head"><h2>সংশ্লিষ্ট খবর</h2></div><div class="cards" style="grid-template-columns:repeat(2,minmax(0,1fr))">${related.map(card).join('')}</div></section>
</article><aside><div class="rail-sticky">${adSlot('inArticle')}${rail(arts)}${adSlot('inArticle')}</div></aside></div>`;
 return layout(`${a.headline} | Bangla News Update`,a.summary,main,arts,a.category,a.image||'/banner.jpg');}
function categoryPage(cat,arts){
 const items=cat==='সর্বশেষ'?arts:arts.filter(a=>a.category===cat);
 const main=`<section class="sec"><div class="sec-head"><h2>${esc(cat)}</h2></div>
${items.length?`<div class="cards">${items.map((a,i)=>card(a)+((i+1)%4===0&&i+1<items.length?adSlot('large','cat-ad'):'' )).join('')}</div>`:'<p>এই বিভাগে এখনো খবর নেই। শীঘ্রই আসছে।</p>'}${adSlot('large')}</section>`;
 return layout(`${cat} | Bangla News Update | বাংলা খবর`,`${cat} বিভাগের সর্বশেষ বাংলা খবর — Bangla News Update`,main,arts,cat);}
const server=http.createServer((req,res)=>{nativeUsed=false;
 const url=new URL(req.url,'http://x');const arts=articles();
 const send=(html,code=200)=>{res.writeHead(code,{'Content-Type':'text/html; charset=utf-8'});res.end(html);};
 if(url.pathname.startsWith('/images/')){const f=path.join(__dirname,'public',url.pathname.slice(1));
  if(fs.existsSync(f)&&f.startsWith(path.join(__dirname,'public','images'))){res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'public,max-age=86400'});return res.end(fs.readFileSync(f));}res.writeHead(404);return res.end('not found');}
 if(url.pathname.startsWith('/videos/')){const f=path.join(__dirname,'public',url.pathname.slice(1));
  if(fs.existsSync(f)&&f.startsWith(path.join(__dirname,'public','videos'))){res.writeHead(200,{'Content-Type':'video/mp4','Cache-Control':'public,max-age=86400'});return res.end(fs.readFileSync(f));}res.writeHead(404);return res.end('not found');}
 if(url.pathname==='/logo.png'||url.pathname==='/banner.png'||url.pathname==='/banner.jpg'){const f=path.join(__dirname,'public',url.pathname.slice(1));
  if(fs.existsSync(f)){res.writeHead(200,{'Content-Type':url.pathname.endsWith('.jpg')?'image/jpeg':'image/png','Cache-Control':'public,max-age=86400'});return res.end(fs.readFileSync(f));}}
 if(url.pathname==='/robots.txt'){res.writeHead(200,{'Content-Type':'text/plain'});return res.end('User-agent: *\nAllow: /\nSitemap: /sitemap.xml\n');}
 if(url.pathname==='/sitemap.xml'){const base=`https://${req.headers.host}`;
  const urls=['/',...CATS.map(c=>'/category/'+encodeURIComponent(c)+'/'),...arts.map(a=>'/news/'+a.id+'/')];
  res.writeHead(200,{'Content-Type':'application/xml'});
  return res.end(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u=>`<url><loc>${base}${u}</loc></url>`).join('')}</urlset>`);}
 if(url.pathname==='/')return send(home(arts));
 if(url.pathname.startsWith('/news/')){const a=arts.find(x=>x.id===decodeURIComponent(url.pathname.slice(6).replace(/\/$/,'')));
  return a?send(articlePage(a,arts)):send(layout('খবর পাওয়া যায়নি | Bangla News Update','','<h1>খবরটি পাওয়া যায়নি</h1><p><a href="/">হোমপেজে ফিরুন</a></p>',arts),404);}
 if(url.pathname.startsWith('/category/'))return send(categoryPage(decodeURIComponent(url.pathname.slice(10).replace(/\/$/,'')),arts));
 return send(layout('পেজ পাওয়া যায়নি | Bangla News Update','','<h1>পেজটি পাওয়া যায়নি</h1><p><a href="/">হোমপেজে ফিরুন</a></p>',arts),404);});
server.listen(PORT,()=>console.log(`Bangla News Update running on http://localhost:${PORT}`));
