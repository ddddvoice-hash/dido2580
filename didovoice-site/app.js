const $=s=>document.querySelector(s);
const audio=$('#audio');let samples=[],visible=[],queue=[],current=null,category='전체';
const previewLimit=6;
const languageMenu=$('#site-language');
const categoryKeys=Object.fromEntries(['전체',...VoiceSearch.categories].map((name,index)=>[
 name,['all','games','animation','acting','ads','narration','broadcast','ivr','description','shopping','other'][index]
]));
let locale='ko';
let catalogFailed=false;
const creditTitles=Array.from(document.querySelectorAll('.credits-band .wrap > p, [data-credit-title]'),node=>({node,title:node.textContent}));
const creditRoles=Array.from(document.querySelectorAll('[data-credit-role]'),node=>({node,role:node.textContent}));
const originalText=Object.entries(localizedText).flatMap(([selector,key])=>
 Array.from(document.querySelectorAll(selector),node=>({node,key,html:node.innerHTML}))
);
const originalAttributes=Object.entries(localizedAttributes).flatMap(([selector,attributes])=>{
 const node=$(selector);
 return Object.entries(attributes).map(([attribute,key])=>({node,attribute,key,value:node.getAttribute(attribute)}));
});
const translate=(key,fallback='')=>translations[locale][key]??fallback;
const categoryName=name=>translate(categoryKeys[name],name);
const catalogKey=value=>value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const knownNamesByKey=new Map(Object.keys(sampleNames).map(name=>[catalogKey(name),name]));

function titleIn(sample,language=locale){
 if(sample.titleKey)return translations[language][sample.titleKey]||sample.title;
 if(language==='ko')return sampleNameVariants[sample.title]?.ko||sample.title;
 const [_,base,suffix='']=sample.title.match(/^(.*?)( · \d+)?$/u);
 if(base.endsWith(' 샘플'))return `${translations[language][categoryKeys[sample.category]]}${suffix}`;
 return (sampleNameVariants[base]?.[language]||sampleNames[base]||base)+suffix;
}
const roleIn=(sample,language=locale)=>translations[language][sample.roleKey]||descriptorIn(sample.role,language);
function renderActing(){
 $('#acting-grid').innerHTML=samples.filter(sample=>sample.actingUrl).map(sample=>{
  const role=roleIn(sample);
  return `
  <li>
   <a class="acting-play" href="${esc(sample.actingUrl)}" target="_blank" rel="noopener noreferrer">
    <img class="acting-thumbnail" src="${esc(sample.actingImage||sample.image)}" alt="" width="96" height="64" loading="lazy">
    <span class="acting-card-label">
     <strong>${esc(titleIn(sample))}</strong>
     ${role?`<small>${esc(role)}</small>`:''}
     ${sample.clipKey?`<small>${esc(translate(sample.clipKey))}</small>`:''}
    </span>
    <span class="sr-only"> · ${esc(translate('actingWatch'))}</span>
    <span class="acting-play-icon" aria-hidden="true">${playIcon}</span>
   </a>
  </li>`;
 }).join('');
}
function descriptorIn(value,language=locale){
 if(language==='ko')return value;
 const dictionary=translations[language];
 if(value==='내레이션')return dictionary.narration;
 if(value==='광고')return dictionary.ads;
 if(value==='차분한')return dictionary.calm;
 if(value==='애니메이션')return dictionary.animation;
 const name=knownNamesByKey.get(catalogKey(value));
 return sampleDescriptors[value]?.[language]||sampleNameVariants[name]?.[language]||sampleNames[name]||
  (/[가-힣]/u.test(value)?'':value);
}
function updateNowPlaying(){
 if(!current)return;
 $('#now-title').textContent=titleIn(current);
 $('#now-role').textContent=roleIn(current);
 $('#now-category').textContent=categoryName(current.category);
}

const countLabel=count=>locale==='ko'?`${count}개의 샘플`:`${new Intl.NumberFormat(locale).format(count)} · ${translate('samples')}`;

function changeLanguage(requested){
 locale=Object.hasOwn(translations,requested)?requested:'ko';
 document.documentElement.lang=locale;
 languageMenu.value=locale;
 document.title=locale==='ko'?koreanTitle:`Titus Kim | ${translate('samples')} · ${translate('profile')}`;
 for(const {node,key,html} of originalText){
  if(locale==='ko')node.innerHTML=html;
  else node.textContent=translate(key,node.textContent);
 }
 for(const {node,attribute,key,value} of originalAttributes){
  node.setAttribute(attribute,translate(key,value));
 }
 for(const credit of creditTitles)credit.node.textContent=titleIn(credit);
 for(const credit of creditRoles)credit.node.textContent=descriptorIn(credit.role)||credit.role;
 updateFilters();
 renderActing();
 render();
 sync();
 updateNowPlaying();
 if(catalogFailed)showCatalogError();
}
function updateFilters(){
 if(!samples.length)return;
 $('#filters').innerHTML=['전체',...VoiceSearch.categories].map(name=>{
  const count=name==='전체'?samples.length:samples.filter(sample=>sample.category===name).length;
  return `<button class="filter" data-category="${esc(name)}" aria-pressed="false">${esc(categoryName(name))} <span>${count}</span></button>`;
 }).join('');
 document.querySelectorAll('.feature-card').forEach(button=>{
  const sample=samples.find(item=>item.id===button.dataset.play);
  button.querySelector('.feature-cat').textContent=categoryName(sample.category);
  button.querySelector('.feature-info strong').textContent=titleIn(sample);
  button.querySelector('.feature-info small').textContent=descriptorIn(sample.role);
 });
}
function showCatalogError(){
 const message=document.createElement('p');
 message.setAttribute('role','alert');
 message.textContent=translate('loadError');
 $('#sample-list').replaceChildren(message);
 $('#empty').hidden=true;
 $('#hero-play').disabled=true;
}
const koreanTitle=document.title;
languageMenu.addEventListener('change',()=>{
 const url=new URL(location.href);
 if(languageMenu.value==='ko')url.searchParams.delete('lang');
 else url.searchParams.set('lang',languageMenu.value);
 history.replaceState(history.state,'',url);
 changeLanguage(languageMenu.value);
});
const playIcon='<span class="play-icon" aria-hidden="true"></span>',pauseIcon='<span class="pause-icon" aria-hidden="true"></span>';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=n=>`${Math.floor((n||0)/60)}:${String(Math.floor((n||0)%60)).padStart(2,'0')}`;
function playing(s){return current?.id===s.id&&!audio.paused;}
function sampleRow(s) {
 const title=esc(titleIn(s)), role=esc(roleIn(s)), id=esc(s.id);
 const platform=esc(s.sourcePlatform||'Instagram');
 const coverLabel=esc(categoryName(s.category));
 const thumbnail=s.image
  ? `<img class="row-cover" src="${esc(s.image)}" loading="lazy" decoding="async" alt="">`
  : `<span class="row-cover instagram-cover" aria-hidden="true">${coverLabel}</span>`;
 const brandContent=s.brandImage
  ? `<img src="${esc(s.brandImage)}" loading="lazy" decoding="async" alt="">`
  : `<span>${esc(s.brandLabel==='광고'?categoryName(s.category):(s.brandLabel&&descriptorIn(s.brandLabel))||titleIn(s))}</span>`;
 const picture=s.category==='광고'
  ? `<span class="row-cover brand-cover" aria-hidden="true">${brandContent}</span>`
  : thumbnail;
 const source=s.externalUrl
  ? `<a class="source-link" href="${esc(s.externalUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${title} ${role} · ${esc(translate('original'))} (${platform})">${esc(translate('original'))}</a>`
  : `<button class="row-play" data-play="${id}" aria-label="${title} ${role} ${esc(translate(playing(s)?'pause':'play'))}">${playing(s)?pauseIcon:playIcon}</button>`;
 const originalLinks=[[s.instagram,'Instagram'],[s.src&&s.actingUrl,'YouTube']];
 const original=originalLinks.filter(([url])=>url).map(([url,platformName])=>
  `<a class="inline-original" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${platformName} · ${esc(translate('original'))}</a>`
 ).join('');
 return `<article class="row ${current?.id===s.id?'active':''} ${s.externalUrl?'external-row':''}" data-id="${id}">${picture}<div class="row-text"><span class="row-title">${title}</span><div class="row-sub">${role}</div>${original}</div><div class="tags">${[...new Set(s.tags.slice(0,3).map(tag=>descriptorIn(tag)).filter(Boolean))].map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div><span class="row-duration">${s.src?time(s.duration):platform}</span>${source}</article>`;
}
function render(){
 const query=$('#search').value;
 const matched=VoiceSearch.filter(samples,category,query);
 visible=VoiceSearch.categories.flatMap(c=>matched.filter(s=>s.category===c));
 $('#count').textContent=countLabel(visible.length);
 $('#sample-list').innerHTML=VoiceSearch.categories.map(c=>{
  const entries=visible.filter(s=>s.category===c);
  if(!entries.length)return '';
  return `<section class="sample-group" aria-label="${esc(categoryName(c))}"><h3>${esc(categoryName(c))} <span>${entries.length}</span></h3>${entries.slice(0,category==='전체'&&!query.trim()?previewLimit:entries.length).map(sampleRow).join('')}${category==='전체'&&!query.trim()&&entries.length>previewLimit?`<button class="group-more" data-category="${esc(c)}">${esc(translate('more'))} · ${esc(categoryName(c))} (${entries.length})</button>`:''}</section>`;
 }).join('');
 $('#reset-search').hidden=!query;
 $('#empty').hidden=!samples.length||visible.length>0;
 document.querySelectorAll('.filter').forEach(button=>{
  const active=button.dataset.category===category;
  button.classList.toggle('active',active);
  button.setAttribute('aria-pressed',String(active));
 });
}
function sync(){
 document.querySelectorAll('[data-play]').forEach(b=>{
  const id=b.dataset.play,yes=current?.id===id,live=yes&&!audio.paused;
  const icon=b.querySelector('.round-play')||b;
  b.classList.toggle('active',yes);
  icon.innerHTML=live?pauseIcon:playIcon;
  const s=samples.find(s=>s.id===id);
  b.setAttribute('aria-label',`${titleIn(s)} ${roleIn(s)} ${translate(live?'pause':'play')}`.replace(/ +/g,' '));
 });
 document.querySelectorAll('.row').forEach(r=>r.classList.toggle('active',r.dataset.id===current?.id));
 $('#toggle').innerHTML=audio.paused?playIcon:pauseIcon;$('#toggle').setAttribute('aria-label',translate(audio.paused?'play':'pause'));
 const featuredPlaying=!!current&&current.id===samples[0]?.id&&!audio.paused;
 $('#hero-play').innerHTML=`${featuredPlaying?pauseIcon:playIcon}${esc(translate(featuredPlaying?'pause':'listen'))}`;
}
async function play(id,newQueue){
 const s=samples.find(s=>s.id===id);if(!s?.src)return;
 if(newQueue)queue=newQueue.filter(x=>x.src).map(x=>x.id);
 $('#player').hidden=false;document.body.classList.add('has-player');$('#player-error').hidden=true;
 if(current?.id===id){if(audio.paused)await start();else audio.pause();return;}
 current=s;audio.src=s.src;$('#now-image').src=s.image;updateNowPlaying();$('#total').textContent=time(s.duration);$('#elapsed').textContent='0:00';$('#seek').value=0;
 $('#player-wave').innerHTML=s.wave.map(v=>`<i style="height:${Math.max(3,v*22)}px"></i>`).join('');sync();await start();
}
async function start(){try{await audio.play();}catch(e){if(e.name!=='AbortError'){$('#player-error').textContent=translate('error');$('#player-error').hidden=false;}}sync();}
function next(step){if(!current)return;const list=queue.length?queue:samples.filter(s=>s.src).map(s=>s.id);let i=list.indexOf(current.id);if(i<0)i=0;play(list[(i+step+list.length)%list.length]);}
audio.addEventListener('play',sync);audio.addEventListener('pause',sync);
audio.addEventListener('timeupdate',()=>{const pct=audio.duration?audio.currentTime/audio.duration:0;$('#elapsed').textContent=time(audio.currentTime);$('#seek').value=Math.round(pct*1000);$('#seek').setAttribute('aria-valuetext',`${time(audio.currentTime)} / ${time(audio.duration||current?.duration)}`);document.querySelectorAll('#player-wave i').forEach((b,i)=>b.classList.toggle('played',i/64<pct));});
audio.addEventListener('ended',()=>{if($('#autoplay').checked)next(1);else sync();});
audio.addEventListener('error',()=>{$('#player-error').textContent=translate('error');$('#player-error').hidden=false;sync();});
$('#seek').addEventListener('input',e=>{if(Number.isFinite(audio.duration))audio.currentTime=Number(e.target.value)/1000*audio.duration;});
$('#toggle').addEventListener('click',()=>audio.paused?start():audio.pause());$('#previous').addEventListener('click',()=>next(-1));$('#next').addEventListener('click',()=>next(1));
$('#close-player').addEventListener('click',()=>{audio.pause();$('#player').hidden=true;document.body.classList.remove('has-player');});
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-play]');
 if(btn){
  const playlist=btn.classList.contains('feature-card')?samples:visible;
  play(btn.dataset.play,playlist);
 }
 const q=e.target.closest('[data-query]');
 if(q){category='전체';$('#search').value=q.dataset.query;render();$('#search').focus();}
 const f=e.target.closest('[data-category]');
 if(f){category=f.dataset.category;render();if(f.classList.contains('group-more'))document.querySelector('.filter.active')?.focus();}
});
$('#search').addEventListener('input',render);$('#reset-search').addEventListener('click',()=>{$('#search').value='';render();$('#search').focus();});$('#clear-search').addEventListener('click',()=>{category='전체';$('#search').value='';render();});
$('#hero-play').addEventListener('click',()=>{if(samples.length)play(samples[0].id,samples);});
$('#copy-email').addEventListener('click',async()=>{try{await navigator.clipboard.writeText('cjhunters@naver.com');$('#toast').textContent=translate('copied');$('#toast').classList.add('visible');setTimeout(()=>$('#toast').classList.remove('visible'),2500);}catch{$('#copy-email').textContent='cjhunters@naver.com';}});
async function init(){
 const requested=new URLSearchParams(location.search).get('lang')||'ko';
 changeLanguage(requested);
 $('#empty').hidden=true;
 try{
  const response=await fetch('samples.json?v=23');
  if(!response.ok)throw Error('samples');
  samples=(await response.json()).map(sample=>{
   const aliases=[...(sample.aliases||[]),...(sampleAlternateNames[sample.id]||[])];
   for(const [language,dictionary] of Object.entries(translations)){
    aliases.push(titleIn(sample,language),roleIn(sample,language));
    aliases.push(...sample.tags.map(tag=>descriptorIn(tag,language)).filter(Boolean));
    const name=dictionary[categoryKeys[sample.category]];
    if(name)aliases.push(name);
    if(sample.id==='trickster'&&dictionary.trickster)aliases.push(dictionary.trickster);
    if(sample.tags.includes('차분한')&&dictionary.calm)aliases.push(dictionary.calm);
   }
   return {...sample,aliases};
  });
  $('#featured').innerHTML=samples.slice(0,3).map(sample=>`<button class="feature-card" data-play="${esc(sample.id)}"><div class="feature-visual"><img src="${esc(sample.image)}" alt=""><span class="feature-cat"></span><span class="round-play">${playIcon}</span></div><div class="feature-info"><div><strong>${esc(sample.title)}</strong><small>${esc(sample.role)}</small></div><span>${time(sample.duration)}</span></div></button>`).join('');
  changeLanguage(locale);
 }catch{
  catalogFailed=true;
  showCatalogError();
 }
}
init();
