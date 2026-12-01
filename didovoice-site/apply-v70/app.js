const $=s=>document.querySelector(s);
const audio=$('#audio');let samples=[],visible=[],queue=[],current=null,category='전체';
const captions=CaptionKit.createPlayer(audio,$('#player .sample-actions'),$('#inline-captions'));
const onCameraCaptions=Array.from(document.querySelectorAll('[data-caption-video]'),video=>{
 const card=video.closest('.appearance-card');
 const player=CaptionKit.createPlayer(video,card.querySelector('.caption-controls'),card.querySelector('.caption-output'));
 video.addEventListener('play',()=>player.update(video.dataset.captionVideo,locale),{once:true});
 return {video,player};
});
let latestUpload='';
const bookingReferences=new Map();
const maxListeningItems=5;
const listeningKey='didovoice-listening-list';
let listeningIds=[];
const previewLimit=6;
const languageMenu=$('#site-language');
const categoryMenu=$('#filters');
const videoDialog=$('#sample-video-dialog');
let videoSample=null;
let audioArtwork=null;
let audioStage=null;
let homeSample=null;
let homeAutoplay=null;
let castingPlayback=null;
const castingEvents=new Set();
const characterFilters={kind:'',age:'',tone:'',format:''};
const characterSearch=$('#character-search');
const characterPanel=$('#character-filter-panel');
const directFilter=$('#library-direct');
const tokusatsuAnchor='#acting-tokusatsu';
const castingDemos=[
 {id:'manju',category:'게임',tone:'character'},
 {id:'asahi-shokusai',category:'광고',tone:'commercial'},
 {id:'ytn',category:'내레이션',tone:'narration'},
 {id:'ig-DXWug9_ErEL',category:'화면해설',tone:'description'}
];
const castingTitles={
 ko:'분야별 대표 샘플',en:'Casting demos',fr:'Démos par spécialité',es:'Muestras por especialidad',
 ja:'ジャンル別ボイスサンプル','zh-CN':'按类型试听','pt-BR':'Demonstrações por categoria',
 ru:'Демо по жанрам',th:'เดโมแยกตามประเภท',id:'Demo berdasarkan kategori'
};
const appearanceHeadings={
 ko:'직접 출연',en:'On camera',fr:'À l’écran',es:'En cámara',ja:'本人出演','zh-CN':'本人出镜',
 'pt-BR':'Em cena',ru:'В кадре',th:'ผลงานหน้ากล้อง',id:'Tampil di layar'
};
const appearanceEnglish={
 welcome:'Welcome to Hi Korea · Episode 2',suddenly:'Suddenly, One Day',tv:'TV appearance',mbn:'MBN · As Ahn Chi-beom',
 travel:'Vietnam vs. Laos',host:'Travel shopping host',trickster:'The Trickster · Studio performance',
 performance:'Voice acting in the studio',pokemon:'Pokémon commercial · Behind the scenes',
 recording:'Commercial recording',instagram:'Instagram original',youtube:'YouTube original'
};
const appearanceText=Array.from(document.querySelectorAll('[data-appearance-label]'),element=>
 ({element,key:element.dataset.appearanceLabel,korean:element.textContent}));
const featuredLogos={
 trickster:['dead-by-daylight'],
 manju:['cookierun-en','cookierun-ko'],
 tuxedo:['sailor-moon']
};
const {categoryKeys,characterCategories}=VoiceSearch;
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
const categoryName=name=>name==='4dvoice'?'@4dvoice':name==='recent'?CharacterCatalog.label('recent',locale):name==='audio'?CharacterCatalog.label('audio',locale):name==='낭독·ASMR'?CharacterCatalog.label('reading',locale):translate(categoryKeys[name],name);
const catalogKey=value=>value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const knownNamesByKey=new Map(Object.keys(sampleNames).map(name=>[catalogKey(name),name]));

function titleIn(sample,language=locale){
 if(sample.titleKey)return translations[language][sample.titleKey]||sample.title;
 if(language==='ko')return sampleNameVariants[sample.title]?.ko||sample.title;
 const [_,base,suffix='']=sample.title.match(/^(.*?)( · \d+)?$/u);
 if(base.endsWith(' 샘플'))return `${translations[language][categoryKeys[sample.category]]}${suffix}`;
 const name=sampleNameVariants[base]?.[language]||sampleNames[base]||CaptionKit.translateText(base,language);
 return name ? name+suffix : CaptionKit.translateText(sample.title,language)||sample.title;
}
const roleIn=(sample,language=locale)=>translations[language][sample.roleKey]||descriptorIn(sample.role,language);
function featuredLogo(sample){
 const [international,korean]=featuredLogos[sample.id]||[];
 const name=(locale==='ko'&&korean)||international;
 return name?`images/featured-logos/${name}.webp`:'';
}
function posterFallback(sample, extra=''){
 return `<span class="poster-standin ${extra}" aria-hidden="true"><span class="poster-meter"></span><span>${esc(categoryName(sample.category))}</span></span>`;
}
document.addEventListener('error',event=>{
 const image=event.target;
 if(image.tagName==='IMG'&&image.hasAttribute('data-sample-art')){
  image.hidden=true;
  image.closest('[data-poster-host]')?.classList.add('poster-load-failed');
 }
},true);
document.addEventListener('load',event=>{
 const image=event.target;
 if(image.tagName==='IMG'&&image.hasAttribute('data-sample-art')){
  image.closest('.sample-thumbnail')?.classList.add('poster-loaded');
 }
},true);
function actingCard(sample){
 const {primary,secondary}=SampleEffects.appearance(sample);
 const role=roleIn(sample)||sample.role;
 const title=titleIn(sample);
 const url=sample.actingUrl||sample.externalUrl;
 const cover=sample.actingImage||sample.image;
 const episode=sample.referenceUrl||((sample.sourcePlatform==='NAVER Blog'||sample.episodeOnly)?sample.externalUrl:'');
 const {age,traits}=CharacterCatalog.describe(sample.id);
 const toneLabels=traits.map(key=>CharacterCatalog.label(key,locale));
 const ageLabel=age?CharacterCatalog.label(age,locale):'';
 const formatLabel=CharacterCatalog.label(CharacterCatalog.format(sample),locale);
 const cornerLabel=sample.duration?time(sample.duration):formatLabel;
 const episodeLabel=CharacterCatalog.label('episode',locale);
 const video=sampleVideo(url,sample);
 const label=esc([title,role,sample.episodeOnly?episodeLabel:translate(sample.src||video?'play':'original')].filter(Boolean).join(' · '));
 const externalMark=sample.episodeOnly||sample.sourcePlatform==='NAVER Blog'?'EP':'↗';
 const icon=`<span class="acting-play-icon" aria-hidden="true">${sample.src||video?playIcon:externalMark}</span>`;
 const videoBinding=video?` data-video-sample="${esc(sample.id)}"`:'';
 const control=sample.src
  ? `<button type="button" class="acting-control" data-play="${esc(sample.id)}" aria-label="${label}">${icon}</button>`
  : `<a class="acting-control" href="${esc(url)}"${videoBinding} target="_blank" rel="noopener noreferrer" aria-label="${label}">${icon}</a>`;
 const coverImage=path=>`<img class="voice-image" data-sample-art src="${esc(path)}" alt="" width="320" height="400" loading="lazy" decoding="async">`;
 const art=sample.alternateImage?`<span class="voice-split-cover">${coverImage(cover)}${coverImage(sample.alternateImage)}</span>`:cover?coverImage(cover):'';
 const name=`<strong>${esc(role||title)}</strong>`;
 const episodeAttributes=episode?`href="${esc(episode)}" target="_blank" rel="noopener noreferrer"`:'';
 const extraEpisode=sample.extraEpisodeUrl
  ? `<a class="voice-extra-episode" href="${esc(sample.extraEpisodeUrl)}" target="_blank" rel="noopener noreferrer">${esc(CharacterCatalog.label('moreEpisode',locale))}</a>`:'';
 const recording=sample.behindScenesUrl
  ? `<a class="voice-extra-episode" href="${esc(sample.behindScenesUrl)}" target="_blank" rel="noopener noreferrer">${esc(CharacterCatalog.label('recording',locale))}</a>`:'';
 const episodes=(sample.episodes||[]).map(({number,url,locale:episodeLocale})=>{
  const text=locale==='ko'?`${number}화`:`${episodeLabel} ${number}`;
  const language=episodeLocale&&episodeLocale!=='ko'?` · ${esc(episodeLocale.toUpperCase())}`:'';
  return `<a class="voice-extra-episode" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}${language}</a>`;
 }).join('');
 return `<li><article class="acting-play voice-tile" data-voice-id="${esc(sample.id)}" data-poster-category="${esc(sample.category)}" data-poster-trait="${esc(traits[0]||'')}" style="--sample-accent:${primary};--sample-halo:${secondary}">
  <div class="voice-frame" data-poster-host${cover?'':' data-no-art'}>
   ${posterFallback(sample,'voice-standin')}
   ${episode?`<a class="voice-poster-link" ${episodeAttributes} tabindex="-1" aria-hidden="true">${art}</a>`:art}
   <span class="voice-format" aria-hidden="true">${esc(cornerLabel)}</span>
   <span class="voice-age">${esc(ageLabel||categoryName(sample.category))}</span>
   <div class="voice-poster-title">
    ${toneLabels.length?`<span class="voice-poster-trait">${esc(toneLabels[0])}</span>`:''}
    ${episode?`<a class="voice-name-link" ${episodeAttributes}>${name}<span class="sr-only"> · ${esc(episodeLabel)}</span></a>`:name}
    ${role?`<span class="voice-work">${esc(title)}</span>`:''}
   </div>
   ${control}
  </div>
  <div class="voice-info">
   <div class="voice-tags">${toneLabels.slice(1).map(text=>`<span>${esc(text)}</span>`).join('')}<span class="voice-origin">${esc(sample.sourcePlatform||formatLabel)}</span></div>
   ${episodes?`<div class="voice-episode-links">${episodes}</div>`:episode&&!sample.episodeOnly?`<span class="voice-episode" aria-hidden="true">${esc(translate('episodePost'))}</span>`:''}
   ${extraEpisode}
   ${recording}
   ${sampleShareButton(sample)}
  </div></article></li>`;
}
function sampleVideo(value,sample){
 if(!value||sample?.embedDisabled)return null;
 let url;
 try{url=new URL(value,location.href);}catch{return null;}
 if(url.protocol!=='https:')return null;
 if(url.hostname==='www.youtube.com'&&url.pathname==='/watch'){
  const id=url.searchParams.get('v');
  if(/^[a-zA-Z0-9_-]{11}$/.test(id||'')){
   return {platform:'youtube',src:youtubeEmbed(id)};
  }
 }
 return null;
}
function youtubeEmbed(id){
 const query=new URLSearchParams({autoplay:'1',playsinline:'1',cc_lang_pref:CaptionKit.youtubeLanguage(locale),hl:locale});
 if(locale!=='ko')query.set('cc_load_policy','1');
 return `https://www.youtube-nocookie.com/embed/${id}?${query}`;
}
const playsOnSite=sample=>Boolean(sample.src||sampleVideo(sample.externalUrl,sample)?.platform==='youtube');
const playbackRank=sample=>sample.src?2:Number(playsOnSite(sample));
const is4dvoice=sample=>sample.publicationSource==='youtube-4dvoice'||
 [sample.instagram,sample.externalUrl,sample.referenceUrl].some(url=>url?.startsWith('https://www.instagram.com/4dvoice/'));

function trackCasting(event,sample){
 if(navigator.globalPrivacyControl||navigator.doNotTrack==='1')return;
 const key=event+':'+sample;
 if(castingEvents.has(key))return;
 castingEvents.add(key);
 fetch('/api/casting-events',{method:'POST',credentials:'omit',keepalive:true,referrerPolicy:'no-referrer',
  headers:{'content-type':'application/json'},body:JSON.stringify({event,sample})})
  .then(response=>{if(!response.ok)castingEvents.delete(key);})
  .catch(()=>castingEvents.delete(key));
}
const sampleLabel=sample=>[titleIn(sample),roleIn(sample)].filter(Boolean).join(' · ');
function sampleLink(sample){
 const url=new URL('https://didovoice.com/');
 if(locale!=='ko')url.searchParams.set('lang',locale);
 url.searchParams.set('sample',sample.id);
 url.hash='samples';
 return url.href;
}
const listLabel=key=>CharacterCatalog.label(key,locale);
const listeningSamples=()=>listeningIds.map(id=>samples.find(sample=>sample.id===id&&sample.src)).filter(Boolean);
function loadListeningList(shared){
 let stored='';
 if(shared===null)try{stored=localStorage.getItem(listeningKey)||'';}catch{}
 const eligible=new Set(samples.filter(sample=>sample.src).map(sample=>sample.id));
 listeningIds=[...new Set((shared??stored).slice(0,512).split(','))].filter(id=>eligible.has(id)).slice(0,maxListeningItems);
}
function announceList(message){
 const toast=$('#toast');
 toast.textContent=message;
 toast.classList.add('visible');
 setTimeout(()=>toast.classList.remove('visible'),2300);
}
function listeningPick(id){
 if(!samples.some(sample=>sample.id===id&&sample.src))return;
 if(listeningIds.includes(id))listeningIds=listeningIds.filter(item=>item!==id);
 else if(listeningIds.length<maxListeningItems)listeningIds.push(id);
 else{announceList(listLabel('listLimit'));return;}
 try{localStorage.setItem(listeningKey,listeningIds.join(','));}catch{}
 renderListeningList();
 sync();
}
function syncListeningPicks(){
 document.querySelectorAll('[data-list-pick]').forEach(button=>{
  const selected=listeningIds.includes(button.dataset.listPick);
  button.setAttribute('aria-pressed',selected?'true':'false');
  button.textContent=selected?'✓':'+';
 });
 const currentPick=$('#listen-pick-current');
 currentPick.hidden=!current?.src;
 const selected=Boolean(current&&listeningIds.includes(current.id));
 currentPick.setAttribute('aria-pressed',selected?'true':'false');
 currentPick.setAttribute('aria-label',listLabel(selected?'remove':'pick'));
 currentPick.textContent=`${selected?'✓ ':''}${listLabel('listenList')} · ${listeningIds.length}/${maxListeningItems}`;
}
function renderListeningList(){
 const list=listeningSamples();
 const label=`${listLabel('listenList')} · ${list.length}/${maxListeningItems}`;
 $('#listening-list').hidden=!list.length;
 $('#listen-jump').hidden=!list.length;
 $('#listen-jump').textContent=label;
 $('#listen-title').textContent=label;
 $('#listen-share').textContent=listLabel('shareList');
 $('#listen-book').textContent=listLabel('bookList');
 $('#listen-items').innerHTML=list.map(sample=>`<li>
  <button type="button" class="row-play" data-play="${esc(sample.id)}">${playIcon}</button>
  <span>${esc(sampleLabel(sample))}</span>
  <button type="button" class="listen-remove" data-list-remove="${esc(sample.id)}" aria-label="${esc(sampleLabel(sample)+' · '+listLabel('remove'))}">${esc(listLabel('remove'))}</button>
 </li>`).join('');
}
async function shareListeningList(){
 if(!listeningIds.length)return;
 const url=new URL('https://didovoice.com/');
 url.searchParams.set('listen',listeningIds.join(','));
 if(locale!=='ko')url.searchParams.set('lang',locale);
 url.hash='listening-list';
 if(navigator.share){
  try{await navigator.share({title:`Titus Kim · ${listLabel('listenList')}`,url:url.href});return;}
  catch(error){if(error.name==='AbortError')return;}
 }
 try{await navigator.clipboard.writeText(url.href);announceList(translate('copied'));}
 catch{window.prompt(listLabel('shareList'),url.href);}
}
function shareSample(sample){
 if(sample)DidoShare.open(sampleLink(sample),sampleLabel(sample),sample.id);
}
function sampleShareButton(sample,className=''){
 const label=DidoShare.sampleLabel();
 return `<button type="button" class="share-trigger ${className}" data-share-id="${esc(sample.id)}" aria-label="${esc(sampleLabel(sample)+' · '+label)}">${esc(label)}</button>`;
}
function referenceSample(sample){
 if(!sample)return;
 bookingReferences.set(sample.id,sample);
 const type=$('#booking-form select[name="type"]');
 if(!type.value){
  const group=sample.category;
  type.value=characterCategories.includes(group)?'character':
   ['광고','방송 스팟','홈쇼핑·인포머셜'].includes(group)?'commercial':
   ['내레이션','화면해설','ARS','낭독·ASMR'].includes(group)?'narration':'other';
 }
 renderBookingReferences();
 if(videoDialog.open)videoDialog.close();
}
function renderBookingReferences(){
 const heading=translate('sampleReference');
 const remove=CharacterCatalog.label('remove',locale);
 const chosen=Array.from(bookingReferences.values());
 $('#booking-references').hidden=chosen.length===0;
 $('#booking-reference-title').textContent=heading;
 $('#booking-reference-list').innerHTML=chosen.map(sample=>
  `<li><a href="${esc(sampleLink(sample))}" target="_blank" rel="noopener noreferrer">${esc(sampleLabel(sample))}</a><button type="button" data-remove-reference="${esc(sample.id)}" aria-label="${esc(sampleLabel(sample)+' · '+remove)}">${esc(remove)}</button></li>`
 ).join('');
 $('#booking-form input[name="references"]').value=chosen.length?[heading,...chosen.map(sample=>`${sampleLabel(sample)}\n${sampleLink(sample)}`)].join('\n\n'):'';
}
function openSampleVideo(sample,url,video){
 FanRoom.stop();
 audio.pause();
 stopAppearances();
 clearAudioArtwork();
 SampleEffects.stop($('#player'));
 videoSample=sample;
 $('#sample-video-title').textContent=sampleLabel(sample);
 const original=$('#sample-video-original');
 original.href=url;
 original.textContent=video.platform==='youtube'?translate('actingWatch'):`Instagram · ${translate('original')}`;
 const frameHost=$('#sample-video-frame');
 frameHost.dataset.videoPlatform=video.platform;
 const frame=document.createElement('iframe');
 frame.src=video.src;
 frame.title=sampleLabel(sample);
 frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
 frame.allowFullscreen=true;
 frame.referrerPolicy='strict-origin-when-cross-origin';
 frameHost.replaceChildren(frame);
 $('#youtube-caption-note').textContent=CaptionKit.youtubeNote(locale);
 videoDialog.showModal();
 SampleEffects.play(frameHost,sample);
}
function renderActing(){
 $('#tokusatsu-jump').textContent=categoryName('특촬');
 const options={
  kind:characterCategories.map(name=>[name,categoryName(name)]),
  age:CharacterCatalog.ages.map(key=>[key,CharacterCatalog.label(key,locale)]),
  tone:CharacterCatalog.tones.map(key=>[key,CharacterCatalog.label(key,locale)]),
  format:CharacterCatalog.formats.map(key=>[key,CharacterCatalog.label(key,locale)])
 };
 for(const [field,entries] of Object.entries(options)){
  const select=$('#character-'+field);
  select.innerHTML=`<option value="">${esc(CharacterCatalog.label('all',locale))}</option>`+
   entries.map(([key,label])=>`<option value="${esc(key)}">${esc(label)}</option>`).join('');
  select.value=characterFilters[field];
  document.querySelector(`[data-character-label="${field}"]`).textContent=CharacterCatalog.label(field,locale);
 }
 for(const key of ['search','filter'])document.querySelector(`[data-character-label="${key}"]`).textContent=CharacterCatalog.label(key,locale);
 characterSearch.placeholder=CharacterCatalog.label('search',locale);
 const {kind,age,tone,format}=characterFilters;
 const words=characterSearch.value.trim().split(/\s+/u).map(catalogKey).filter(Boolean);
 const active=Object.entries(characterFilters).filter(([,value])=>value);
 const filtering=Boolean(active.length||words.length);
 $('#character-active').innerHTML=active.map(([field,value])=>{
  const label=options[field].find(([key])=>key===value)?.[1]||value;
  return `<button type="button" data-character-clear="${field}" aria-label="${esc(label+' · '+CharacterCatalog.label('clear',locale))}">${esc(label)} <span aria-hidden="true">×</span></button>`;
 }).join('');
 const reset=$('#character-reset');
 reset.textContent=CharacterCatalog.label('reset',locale);
 reset.hidden=!filtering;
 const matching=samples.filter(sample=>{
  if(!characterCategories.includes(sample.category)||sample.id==='yt-dubbing'||(kind&&sample.category!==kind))return false;
  if(!format&&!words.length&&!playsOnSite(sample))return false;
  const metadata=CharacterCatalog.describe(sample.id);
  if((age&&metadata.age!==age)||(tone&&!metadata.traits.includes(tone))||(format&&CharacterCatalog.format(sample)!==format))return false;
  if(!words.length)return true;
  const terms=[sample.title,sample.role,titleIn(sample),roleIn(sample),categoryName(sample.category),...sample.tags,...(sample.aliases||[]),...[metadata.age,...metadata.traits].flatMap(key=>[CharacterCatalog.label(key,locale),CharacterCatalog.label(key,'ko')])];
  const haystack=catalogKey(terms.join(' '));
  return words.every(word=>haystack.includes(word));
 }).sort((a,b)=>Number(playsOnSite(b))-Number(playsOnSite(a)));
 $('#character-count').textContent=samples.length?countLabel(matching.length):'';
 $('#acting-grid').innerHTML=characterCategories.map(name=>{
  const entries=matching.filter(sample=>sample.category===name);
  if(!entries.length)return '';
  const heading=esc(categoryName(name));
  const preview=!filtering&&name!=='특촬'&&entries.length>4;
  const anchor=name==='특촬'?` id="${tokusatsuAnchor.slice(1)}"`:'';
  return `<section class="acting-group"${anchor} aria-label="${heading}"><h3>${heading}</h3><ul class="acting-grid">${entries.slice(0,preview?4:entries.length).map(actingCard).join('')}</ul>
   ${preview?`<button type="button" class="secondary character-more" data-character-kind="${esc(name)}">${esc(translate('more'))} · ${heading} (${entries.length})</button>`:''}</section>`;
 }).join('')||(samples.length?`<p class="character-empty">${esc(CharacterCatalog.label('empty',locale))}</p>`:'');
}
function descriptorIn(value,language=locale){
 if(language==='ko')return value;
 const dictionary=translations[language];
 if(value==='내레이션')return dictionary.narration;
 if(value==='광고')return dictionary.ads;
 if(value==='차분한')return dictionary.calm;
 if(value==='애니메이션')return dictionary.animation;
 const name=knownNamesByKey.get(catalogKey(value));
 return sampleDescriptors[value]?.[language]||sampleNameVariants[name]?.[language]||sampleNames[name]||CaptionKit.translateText(value,language)||
  (/[가-힣]/u.test(value)?'':value);
}
function updateNowPlaying(){
 captions.update(current?.id,locale);
 if(!current)return;
 $('#now-title').textContent=titleIn(current);
 $('#now-role').textContent=roleIn(current);
 $('#now-category').textContent=categoryName(current.category);
 const upcoming=queuedSample(1);
 $('#up-next').hidden=!upcoming||upcoming.id===current.id;
 if(upcoming)$('#up-next-title').textContent=sampleLabel(upcoming);
}

function renderCasting(){
 const section=$('#casting');
 const title=castingTitles[locale]||castingTitles.en;
 $('#casting-title').textContent=title;
 $('.hero-casting-link').textContent=title;
 const grid=$('#casting-grid');
 grid.innerHTML=castingDemos.map(({id,category,tone})=>{
  const sample=samples.find(item=>item.id===id&&item.src);
  if(!sample)return '';
  const label=esc(categoryName(category));
  const name=esc(titleIn(sample));
  const reference=esc(translate('addReference','의뢰에 샘플 담기'));
  const logo=sample.brandImage?`<img class="casting-brand" src="${esc(sample.brandImage)}" alt="" loading="lazy" decoding="async">`:'';
  const link=new URLSearchParams({reference:id});
  if(locale!=='ko')link.set('lang',locale);
  const genre=new URLSearchParams({filter:categoryKeys[category]});
  if(locale!=='ko')genre.set('lang',locale);
  return `<li class="casting-card" data-casting-tone="${tone}">
   <div class="casting-visual">
    <img class="casting-image" src="${esc(sample.image)}" alt="" loading="lazy" decoding="async">
    ${logo}<span class="casting-category">${label}</span>
    <button type="button" class="casting-play" data-play="${esc(id)}" aria-label="${name} ${esc(translate('play'))}"><span class="casting-play-icon">${playIcon}</span></button>
   </div>
   <div class="casting-copy">
    <div class="casting-name"><h3>${name}</h3><span>${time(sample.duration)}</span></div>
    <p>${esc(roleIn(sample))}</p>
    <div class="casting-actions"><a class="casting-reference" data-casting-reference="${esc(id)}" href="?${esc(link.toString())}#booking" aria-label="${name} · ${reference}">${reference}</a>
    ${sampleShareButton(sample)}</div>
    <a class="casting-genre" data-catalog-filter="${esc(category)}" href="?${esc(genre.toString())}#samples">${label} · ${esc(translate('more'))}</a>
   </div>
  </li>`;
 }).join('');
 section.hidden=!grid.firstElementChild;
 $('.hero-casting-link').hidden=section.hidden;
}

const countLabel=count=>locale==='ko'?`${count}개의 샘플`:`${new Intl.NumberFormat(locale).format(count)} · ${translate('samples')}`;

function changeLanguage(requested){
 locale=Object.hasOwn(translations,requested)?requested:'ko';
 document.documentElement.lang=locale;
 languageMenu.value=locale;
 DidoShare.localize();
 for(const {video,player} of onCameraCaptions){
  if(video.readyState)player.update(video.dataset.captionVideo,locale);
 }
 const pendingLocale=locale;
 CaptionKit.prepareCatalog(pendingLocale).then(changed=>{
  if(changed&&locale===pendingLocale)changeLanguage(pendingLocale);
 });
 document.title=locale==='ko'?koreanTitle:`Titus Kim | ${translate('samples')} · ${translate('profile')}`;
 HomeSample.localize(locale);
 for(const {element,key,korean} of appearanceText){
  element.textContent=key==='heading'?appearanceHeadings[locale]:locale==='ko'?korean:appearanceEnglish[key];
 }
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
 renderCasting();
 renderActing();
 render();
 FanRoom.update(locale,samples,{titleIn,roleIn,translate,pause:()=>{audio.pause();stopAppearances();},sync});
 updateHomeSample();
 updateNowPlaying();
 renderBookingReferences();
 renderListeningList();
 sync();
 if(catalogFailed)showCatalogError();
}

function updateHomeSample(){
 if(!homeSample)return;
 $('#home-preview').hidden=false;
 $('#home-sample-title').textContent=titleIn(homeSample);
 $('#home-sample-title').href=sampleLink(homeSample);
 $('#home-sample-role').textContent=[categoryName(homeSample.category),roleIn(homeSample)||homeSample.role].filter(Boolean).join(' · ');
 $('#home-sample-duration').textContent=time(homeSample.duration);
}
function updateFilters(){
 const latestLink=$('#quick-recent');
 const latestCount=latestUpload?samples.filter(sample=>sample.publishedAt===latestUpload).length:0;
 const archiveCount=samples.filter(is4dvoice).length;
 latestLink.hidden=!latestCount;
 const query=new URLSearchParams({filter:'recent'});
 if(locale!=='ko')query.set('lang',locale);
 latestLink.href=`?${query}#samples`;
 latestLink.textContent=`${categoryName('recent')} · ${latestCount}`;
 const archiveLink=$('#quick-4dvoice');
 query.set('filter','4dvoice');
 archiveLink.href=`?${query}#samples`;
 archiveLink.hidden=!archiveCount;
 archiveLink.textContent=`@4dvoice · ${archiveCount}`;
 if(!samples.length)return;
 const option=name=>{
  const count=name==='4dvoice'?archiveCount:name==='recent'?latestCount:name==='audio'?samples.filter(sample=>sample.src).length:VoiceSearch.filter(samples,name,'').length;
  return `<option value="${esc(name)}">${esc(categoryName(name))} (${count})</option>`;
 };
 categoryMenu.innerHTML=option('전체')+option('audio')+(latestUpload?option('recent'):'')+(archiveCount?option('4dvoice'):'')+option('캐릭터')+VoiceSearch.categoryGroups.map(({label,items})=>
  `<optgroup label="${esc(label.map(key=>translate(key)).join(' · '))}">${items.map(option).join('')}</optgroup>`).join('');
 document.querySelectorAll('.feature-card').forEach(button=>{
  const sample=samples.find(item=>item.id===button.dataset.play);
  button.querySelector('.feature-cat').textContent=categoryName(sample.category);
  button.querySelector('.feature-info strong').textContent=roleIn(sample)||sample.role||titleIn(sample);
  button.querySelector('.feature-info small').textContent=sample.role?titleIn(sample):'';
  const {age,traits}=CharacterCatalog.describe(sample.id);
  button.querySelector('.feature-voice-traits').textContent=[age,...traits].filter(Boolean)
   .map(key=>CharacterCatalog.label(key,locale)).join(' · ');
  const logo=button.querySelector('.feature-logo');
  const path=featuredLogo(sample);
  if(logo&&logo.getAttribute('src')!==path)logo.src=path;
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
 const {primary,secondary}=SampleEffects.appearance(s);
 const title=esc(titleIn(s)), role=esc(roleIn(s)), id=esc(s.id);
 const platform=esc(s.sourcePlatform||'Instagram');
 const cover=s.category==='광고'&&s.brandImage?s.brandImage:s.image;
 const brand=s.category==='광고'&&s.brandImage?' brand-cover':'';
 const picture=`<span class="row-cover sample-thumbnail${brand}" data-poster-host aria-hidden="true">
  ${posterFallback(s)}
  ${cover?`<img data-sample-art src="${esc(cover)}" loading="lazy" decoding="async" alt="">`:''}
 </span>`;
 const videoBinding=sampleVideo(s.externalUrl,s)?` data-video-sample="${id}"`:'';
 const source=s.src
  ? `<button class="row-play" data-play="${id}" aria-label="${title} ${role} ${esc(translate(playing(s)?'pause':'play'))}">${playing(s)?pauseIcon:playIcon}</button>`
  : `<a class="source-link" href="${esc(s.externalUrl)}"${videoBinding} target="_blank" rel="noopener noreferrer" aria-label="${title} ${role} · ${esc(translate(videoBinding?'play':'original'))} (${platform})">${esc(translate(videoBinding?'play':'original'))}</a>`;
 const originalLinks=[[s.instagram,'Instagram'],[s.src&&s.actingUrl,'YouTube'],[s.referenceUrl,s.referencePlatform]];
 const original=originalLinks.filter(([url])=>url).map(([url,platformName])=>
  `<a class="inline-original" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(platformName)} · ${esc(translate('original'))}</a>`
 ).join('');
 const pick=s.src?`<button type="button" class="list-pick" data-list-pick="${id}" aria-label="${title} · ${esc(listLabel('pick'))}" aria-pressed="false">+</button>`:'';
 return `<article class="row ${current?.id===s.id?'active':''} ${s.externalUrl?'external-row':''}" data-id="${id}" style="--sample-accent:${primary};--sample-halo:${secondary}">${picture}<div class="row-text"><div class="row-name"><span class="row-title">${title}</span>${pick}</div><div class="row-sub">${role}</div>${original?`<div class="source-links">${original}</div>`:''}${sampleShareButton(s,'row-share')}</div><div class="tags">${[...new Set(s.tags.slice(0,3).map(tag=>descriptorIn(tag)).filter(Boolean))].map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div><span class="row-duration">${s.src?time(s.duration):platform}</span>${source}</article>`;
}
function render(){
 const query=$('#search').value;
 const inScope=category==='recent'?samples.filter(s=>s.publishedAt===latestUpload):category==='audio'?samples.filter(s=>s.src):category==='4dvoice'?samples.filter(is4dvoice):samples;
 const matched=VoiceSearch.filter(inScope,inScope===samples?category:'전체',query,s=>[
  titleIn(s),roleIn(s),...s.tags.map(tag=>descriptorIn(tag))
 ]).filter(s=>!directFilter.checked||playsOnSite(s));
 visible=VoiceSearch.categories.flatMap(c=>matched.filter(s=>s.category===c)
  .sort((a,b)=>playbackRank(b)-playbackRank(a)));
 $('#library-direct-label').textContent=CharacterCatalog.label('direct',locale);
 $('#count').textContent=countLabel(visible.length);
 $('#sample-list').innerHTML=VoiceSearch.categories.map(c=>{
  const entries=visible.filter(s=>s.category===c);
  if(!entries.length)return '';
  return `<section class="sample-group" data-cat="${esc(c)}" aria-label="${esc(categoryName(c))}"><h3>${esc(categoryName(c))} <span>${entries.length}</span></h3>${entries.slice(0,category==='전체'&&!query.trim()?previewLimit:entries.length).map(sampleRow).join('')}${category==='전체'&&!query.trim()&&entries.length>previewLimit?`<button class="group-more" data-category="${esc(c)}">${esc(translate('more'))} · ${esc(categoryName(c))} (${entries.length})</button>`:''}</section>`;
 }).join('');
 if(audioStage){
  const row=document.querySelector(`#sample-list .row[data-id="${CSS.escape(audioStage.dataset.sampleId)}"]`);
  if(row)row.append(audioStage);
  else clearAudioArtwork();
 }
 $('#reset-search').hidden=!query;
 $('#empty').hidden=!samples.length||visible.length>0;
 categoryMenu.value=category;
 syncListeningPicks();
}
function sync(){
 document.querySelectorAll('[data-play]').forEach(b=>{
  const id=b.dataset.play,yes=current?.id===id,live=yes&&!audio.paused;
  const icon=b.querySelector('.round-play, .acting-play-icon, .fan-icon, .casting-play-icon')||b;
  b.classList.toggle('active',yes);
  icon.innerHTML=live?pauseIcon:playIcon;
  const s=samples.find(s=>s.id===id);
  b.setAttribute('aria-label',`${titleIn(s)} ${roleIn(s)} ${translate(live?'pause':'play')}`.replace(/ +/g,' '));
 });
 document.querySelectorAll('.row').forEach(r=>r.classList.toggle('active',r.dataset.id===current?.id));
 $('#toggle').innerHTML=audio.paused?playIcon:pauseIcon;$('#toggle').setAttribute('aria-label',translate(audio.paused?'play':'pause'));
 const featuredPlaying=Boolean(homeSample)&&current?.id===homeSample.id&&!audio.paused;
 $('#hero-play').innerHTML=`${featuredPlaying?pauseIcon:playIcon}${esc(translate(featuredPlaying?'pause':'play'))}`;
 syncListeningPicks();
}
function showPlayer(){
 $('#player').hidden=false;
 document.body.classList.add('has-player');
}
function clearAudioArtwork(){
 if(audioArtwork)SampleEffects.stop(audioArtwork);
 audioArtwork=null;
 if(audioStage)audioStage.remove();
 audioStage=null;
}
function createAudioStage(row,sample){
 const stage=document.createElement('div');
 stage.className='sample-stage';
 stage.dataset.sampleId=sample.id;
 stage.dataset.posterCategory=sample.category;
 stage.setAttribute('aria-hidden','true');
 const source=sample.category==='광고'?sample.brandImage||sample.image:sample.actingImage||sample.image;
 if(source){
  const art=document.createElement('img');
  art.className='sample-stage-art';
  if(sample.brandImage&&source===sample.brandImage)art.classList.add('sample-stage-logo');
  art.alt='';
  art.src=source;
  art.decoding='async';
  stage.append(art);
 }
 row.append(stage);
 return stage;
}
function playEffects(sample,trigger){
 clearAudioArtwork();
 const featured=trigger?.querySelector('.feature-visual');
 const row=trigger?.closest('#sample-list .row');
 if(row)audioStage=createAudioStage(row,sample);
 audioArtwork=audioStage||featured||trigger?.closest('.voice-frame, .home-preview, [data-casting-tone="character"] .casting-visual');
 animateAudio(sample);
}
function stopAppearances(except){
 for(const video of document.querySelectorAll('#appearances video')){
  if(video!==except)video.pause();
 }
 for(const frame of document.querySelectorAll('#appearances iframe')){
  frame.parentElement.querySelector('button').hidden=false;
  frame.remove();
 }
}
$('#appearances').addEventListener('play',event=>{
 if(event.target.tagName==='VIDEO'){
  FanRoom.stop();
  audio.pause();
  stopAppearances(event.target);
 }
},true);
$('#appearances').addEventListener('click',event=>{
 const button=event.target.closest('[data-appearance-video]');
 if(!button)return;
 const id=button.dataset.appearanceVideo;
 FanRoom.stop();
 audio.pause();
 stopAppearances();
 const iframe=document.createElement('iframe');
 iframe.title=document.getElementById(button.getAttribute('aria-labelledby')).textContent;
 iframe.src=youtubeEmbed(id);
 iframe.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
 iframe.allowFullscreen=true;
 iframe.referrerPolicy='strict-origin-when-cross-origin';
 button.hidden=true;
 button.after(iframe);
 iframe.focus();
});
function animateAudio(sample){
 const playhead=()=>current?.id===sample.id&&!audio.paused&&!audio.ended?audio.currentTime:null;
 if(audioArtwork)SampleEffects.play(audioArtwork,sample,Boolean(audioArtwork.classList.contains('feature-visual')&&featuredLogos[sample.id]),playhead);
 SampleEffects.play($('#player'),sample,false,playhead);
}
async function play(id,newQueue,trigger,automatic=false){
 const s=samples.find(s=>s.id===id);if(!s?.src)return;
 if(trigger?.closest('#casting-grid'))castingPlayback={id,start:audio.currentSrc.endsWith('/'+s.src)?audio.currentTime:0,heard:0};
 else if(castingPlayback?.id!==id)castingPlayback=null;
 homeAutoplay=automatic?id:null;
 if(newQueue)queue=newQueue.filter(x=>x.src).map(x=>x.id);
 $('#player-error').hidden=true;
 if(!automatic){
  showPlayer();
 }
 if(current?.id===id){
  if(audio.paused){
   if(await start()&&current===s&&!audio.paused)playEffects(s,trigger);
  }else audio.pause();
  return;
 }
 clearAudioArtwork();
 current=s;audio.src='/api/'+s.src;
 const cover=$('#now-image');
 cover.hidden=!s.image;
 if(s.image)cover.src=s.image;else cover.removeAttribute('src');
 updateNowPlaying();$('#total').textContent=time(s.duration);$('#elapsed').textContent='0:00';$('#seek').value=0;
 $('#player-wave').innerHTML=s.wave.map(v=>`<i style="height:${Math.max(3,v*22)}px"></i>`).join('');sync();
 const started=await start(automatic);
 if(current!==s)return;
 if(started&&!audio.paused){
  if(automatic)showPlayer();
  playEffects(s,trigger);
 }else if(automatic&&homeAutoplay===id){
  homeAutoplay=null;current=null;audio.removeAttribute('src');audio.load();updateNowPlaying();sync();
 }
}
async function start(silent=false){
 FanRoom.stop();
 stopAppearances();
 try{await audio.play();sync();return true;}
 catch(e){if(!silent&&e.name!=='AbortError'){$('#player-error').textContent=translate('error');$('#player-error').hidden=false;}}
 sync();return false;
}
function queuedSample(step){
 if(!current)return null;
 const list=queue.length?queue:samples.filter(s=>s.src).map(s=>s.id);
 const index=Math.max(0,list.indexOf(current.id));
 return samples.find(s=>s.id===list[(index+step+list.length)%list.length]);
}
function next(step){const sample=queuedSample(step);if(sample)play(sample.id);}
audio.addEventListener('play',sync);
audio.addEventListener('pause',()=>{
 if(audioArtwork)SampleEffects.stop(audioArtwork);
 SampleEffects.stop($('#player'));
 sync();
});
audio.addEventListener('timeupdate',()=>{
 if(homeAutoplay===current?.id&&audio.currentTime>=12){homeAutoplay=null;audio.pause();}
 if(castingPlayback&&current?.id===castingPlayback.id&&!audio.paused){
  const time=audio.currentTime;
  const delta=time-castingPlayback.start;
  if(delta>0&&delta<1.5)castingPlayback.heard+=delta;
  castingPlayback.start=time;
  if(castingPlayback.heard>=10){trackCasting('listen',current.id);castingPlayback=null;}
 }
});
audio.addEventListener('timeupdate',()=>{const pct=audio.duration?audio.currentTime/audio.duration:0;$('#elapsed').textContent=time(audio.currentTime);$('#seek').value=Math.round(pct*1000);$('#seek').setAttribute('aria-valuetext',`${time(audio.currentTime)} / ${time(audio.duration||current?.duration)}`);document.querySelectorAll('#player-wave i').forEach((b,i)=>b.classList.toggle('played',i/64<pct));});
audio.addEventListener('ended',()=>{if(homeAutoplay){homeAutoplay=null;sync();}else if($('#autoplay').checked)next(1);else sync();});
audio.addEventListener('error',()=>{$('#player-error').textContent=translate('error');$('#player-error').hidden=false;sync();});
$('#seek').addEventListener('input',e=>{if(Number.isFinite(audio.duration))audio.currentTime=Number(e.target.value)/1000*audio.duration;});
$('#toggle').addEventListener('click',async()=>{
 homeAutoplay=null;
 if(!audio.paused){audio.pause();return;}
 const sample=current;
 if(sample&&await start()&&current===sample&&!audio.paused)animateAudio(sample);
});$('#previous').addEventListener('click',()=>next(-1));$('#next').addEventListener('click',()=>next(1));
$('#close-player').addEventListener('click',()=>{
 audio.pause();
 homeAutoplay=null;
 clearAudioArtwork();
 SampleEffects.stop($('#player'));
 $('#player').hidden=true;
 document.body.classList.remove('has-player');
});
$('#up-next').addEventListener('click',()=>next(1));
$('#share-audio').addEventListener('click',()=>shareSample(current));
$('#share-video').addEventListener('click',()=>shareSample(videoSample));
$('#reference-audio').addEventListener('click',()=>referenceSample(current));
$('#reference-video').addEventListener('click',()=>referenceSample(videoSample));
$('#listen-share').addEventListener('click',shareListeningList);
$('#listen-book').addEventListener('click',()=>listeningSamples().forEach(referenceSample));
$('#listen-pick-current').addEventListener('click',()=>{if(current)listeningPick(current.id);});
$('#listen-items').addEventListener('click',e=>{
 const button=e.target.closest('[data-list-remove]');
 if(!button)return;
 listeningPick(button.dataset.listRemove);
 ($('#listen-items [data-list-remove]')||$('#search')).focus();
});
$('#booking-reference-list').addEventListener('click',e=>{
 const button=e.target.closest('[data-remove-reference]');
 if(!button)return;
 bookingReferences.delete(button.dataset.removeReference);
 renderBookingReferences();
 ($('#booking-reference-list button')||$('#booking-form textarea[name="details"]')).focus();
});
document.addEventListener('click',e=>{
 const link=e.target.closest('[data-catalog-filter]');
 if(!link||e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
 e.preventDefault();
 category=link.dataset.catalogFilter;
 $('#search').value='';
 history.replaceState(history.state,'',link.href);
 render();
 $('#samples').scrollIntoView();
 $('#library-title').focus({preventScroll:true});
});
$('#close-video').addEventListener('click',()=>videoDialog.close());
videoDialog.addEventListener('close',()=>{const frame=$('#sample-video-frame');SampleEffects.stop(frame);frame.replaceChildren();videoSample=null;});
document.addEventListener('click',e=>{
 const share=e.target.closest('[data-share-id]');
 if(share)shareSample(samples.find(sample=>sample.id===share.dataset.shareId));
 const castingReference=e.target.closest('[data-casting-reference]');
 if(castingReference&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){
  const sample=samples.find(item=>item.id===castingReference.dataset.castingReference);
  if(sample){
   e.preventDefault();
   referenceSample(sample);
   trackCasting('brief',sample.id);
   const booking=$('#booking');
   history.replaceState(history.state,'','#booking');
   booking.scrollIntoView();
   booking.querySelector('input[name="project"]').focus({preventScroll:true});
  }
 }
 const pick=e.target.closest('[data-list-pick]');
 if(pick)listeningPick(pick.dataset.listPick);
 const video=e.target.closest('[data-video-sample]');
 if(video&&!e.defaultPrevented&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&typeof videoDialog.showModal==='function'){
  const s=samples.find(item=>item.id===video.dataset.videoSample);
  const playable=sampleVideo(video.href,s);
  if(s&&playable){e.preventDefault();openSampleVideo(s,video.href,playable);}
 }
 const btn=e.target.closest('[data-play]');
 if(btn){
  const playlist=btn.closest('#casting-grid')?castingDemos.map(({id})=>samples.find(item=>item.id===id)).filter(Boolean):
   btn.closest('#listening-list')?listeningSamples():btn.closest('#acting-grid, #fans')?VoiceSearch.filter(samples,'캐릭터',''):btn.classList.contains('feature-card')?samples:visible;
  play(btn.dataset.play,playlist,btn);
 }
 const f=e.target.closest('[data-category]');
 if(f){category=f.dataset.category;render();categoryMenu.focus();}
 const more=e.target.closest('[data-character-kind]');
 if(more){
  characterFilters.kind=more.dataset.characterKind;
  renderActing();sync();characterPanel.querySelector('summary').focus();
 }
 const clear=e.target.closest('[data-character-clear]');
 if(clear){
  characterFilters[clear.dataset.characterClear]='';
  renderActing();sync();
  ($('#character-active button')||characterPanel.querySelector('summary')).focus();
 }
});
characterPanel.open=matchMedia('(min-width: 781px)').matches;
characterSearch.addEventListener('input',()=>{renderActing();sync();});
$('#tokusatsu-jump').addEventListener('click',event=>{
 if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 for(const key of Object.keys(characterFilters))characterFilters[key]='';
 characterFilters.kind='특촬';
 characterSearch.value='';
 renderActing();sync();
});
for(const field of Object.keys(characterFilters)){
 $('#character-'+field).addEventListener('change',event=>{
  characterFilters[field]=event.currentTarget.value;
  renderActing();sync();
 });
}
$('#character-reset').addEventListener('click',()=>{
 for(const key of Object.keys(characterFilters))characterFilters[key]='';
 characterSearch.value='';
 renderActing();sync();characterSearch.focus();
});
categoryMenu.addEventListener('change',()=>{category=categoryMenu.value;render();});
directFilter.addEventListener('change',render);
$('#search').addEventListener('input',render);$('#reset-search').addEventListener('click',()=>{$('#search').value='';render();$('#search').focus();});$('#clear-search').addEventListener('click',()=>{category='전체';$('#search').value='';directFilter.checked=false;render();});
$('#hero-play').addEventListener('click',event=>{if(homeSample)play(homeSample.id,samples,event.currentTarget);});
$('#home-next').addEventListener('click',event=>{
 homeSample=HomeSample.pick(samples,homeSample?.id);
 updateHomeSample();
 if(homeSample)play(homeSample.id,samples,event.currentTarget);
});
$('#home-book').addEventListener('click',()=>referenceSample(homeSample));
$('#home-autoplay').checked=HomeSample.autoplay;
$('#home-autoplay').addEventListener('change',event=>{
 HomeSample.autoplay=event.currentTarget.checked;
 if(!HomeSample.autoplay&&homeAutoplay){homeAutoplay=null;audio.pause();}
});
$('#copy-email').addEventListener('click',async()=>{try{await navigator.clipboard.writeText('cjhunters@naver.com');$('#toast').textContent=translate('copied');$('#toast').classList.add('visible');setTimeout(()=>$('#toast').classList.remove('visible'),2500);}catch{$('#copy-email').textContent='cjhunters@naver.com';}});
async function init(){
 const params=new URLSearchParams(location.search);
 const requested=params.get('lang')||'ko';
 changeLanguage(requested);
 $('#empty').hidden=true;
 try{
  const response=await fetch('samples.json?v=70');
  if(!response.ok)throw Error('samples');
  samples=(await response.json()).map(sample=>{
   const aliases=[...(sample.aliases||[]),...(sampleAlternateNames[sample.id]||[])];
   for(const [language,dictionary] of Object.entries(translations)){
    aliases.push(titleIn(sample,language),roleIn(sample,language));
    aliases.push(...sample.tags.map(tag=>descriptorIn(tag,language)).filter(Boolean));
    const name=dictionary[categoryKeys[sample.category]];
    if(name)aliases.push(name);
    if(characterCategories.includes(sample.category)){
     const {age,traits}=CharacterCatalog.describe(sample.id);
     aliases.push(dictionary.characters,...[age,...traits].filter(Boolean).map(key=>CharacterCatalog.label(key,language)));
    }
    if(sample.id==='trickster'&&dictionary.trickster)aliases.push(dictionary.trickster);
    if(sample.tags.includes('차분한')&&dictionary.calm)aliases.push(dictionary.calm);
   }
   return {...sample,aliases};
  });
  latestUpload=samples.reduce((date,sample)=>sample.publishedAt>date?sample.publishedAt:date,'');
  loadListeningList(params.get('listen'));
  $('#featured').innerHTML=samples.slice(0,3).map(sample=>{
   const logo=featuredLogo(sample);
   return `<button class="feature-card" data-play="${esc(sample.id)}" data-poster-category="${esc(sample.category)}">
    <div class="feature-visual">
     <img class="feature-character" src="${esc(sample.image)}" alt="">
     <span class="feature-cat"></span><span class="feature-time">${time(sample.duration)}</span>
     ${logo?`<img class="feature-logo" src="${esc(logo)}" alt="" decoding="async"><span class="feature-light" aria-hidden="true"></span>`:''}
     <div class="feature-info"><strong>${esc(sample.role||sample.title)}</strong><small>${esc(sample.role?sample.title:'')}</small><span class="feature-voice-traits"></span></div>
     <span class="round-play">${playIcon}</span>
    </div>
   </button>`;
  }).join('');
  const sharedId=params.get('sample');
  const shared=samples.find(sample=>sample.id===sharedId||sample.legacySampleIds?.includes(sharedId));
  if(shared){
   category=shared.category;
   if(!playsOnSite(shared))directFilter.checked=false;
  }
  else if(params.get('filter')==='recent'&&latestUpload)category='recent';
  else if(params.get('filter')==='4dvoice')category='4dvoice';
  else if(params.get('filter')==='audio')category='audio';
  else category=VoiceSearch.categories.find(name=>categoryKeys[name]===params.get('filter'))||'전체';
  if(location.hash===tokusatsuAnchor)characterFilters.kind='특촬';
  homeSample=HomeSample.pick(samples);
  changeLanguage(locale);
  const requestedReference=samples.find(sample=>sample.id===params.get('reference'));
  if(requestedReference)referenceSample(requestedReference);
  if(homeSample&&HomeSample.autoplay&&!location.hash&&!params.has('sample')&&!params.has('listen')&&document.visibilityState!=='hidden'&&!current){
   play(homeSample.id,samples,$('#hero-play'),true);
  }
  if(shared){
   const row=document.querySelector(`.row[data-id="${CSS.escape(shared.id)}"]`);
   row?.classList.add('shared-sample');
   row?.scrollIntoView({block:'center'});
  }else if(params.has('listen')&&listeningIds.length){
   $('#listening-list').scrollIntoView({behavior:'instant'});
  }else if(location.hash==='#casting'){
   $('#casting').scrollIntoView({behavior:'instant'});
  }else if(location.hash==='#samples'){
   $('#samples').scrollIntoView({behavior:'instant'});
  }else if(location.hash==='#appearances'){
   $('#appearances').scrollIntoView({behavior:'instant'});
  }else if(location.hash===tokusatsuAnchor){
   $(tokusatsuAnchor)?.scrollIntoView({behavior:'instant'});
  }else if(location.hash==='#fans'){
   $('#fans').scrollIntoView({behavior:'instant'});
  }
 }catch{
  catalogFailed=true;
  showCatalogError();
 }
}
init();
