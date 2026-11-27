// 사이트 기본 정보 — 연락처는 공개해도 되는 것만 채워 넣으세요. 비워 두면 화면에 표시되지 않습니다.
window.SITE = {
  name: '김디도',
  nameEn: 'Titus Kim',
  contact: {
    email: '',      // 예: 'booking@example.com'
    phone: '',      // 예: '010-0000-0000'
    instagram: '',  // 예: 'https://instagram.com/...'
    youtube: ''     // 예: 'https://youtube.com/@...'
  }
};

// 샘플 목록. tools/prepare_media.py 를 실행하면 samples.json 이 생성되고,
// samples.json 이 있으면 그 내용(실제 파형·길이 포함)이 이 목록보다 우선합니다.
window.VOICE_SAMPLES = [
  ['trickster','게임','Dead by Daylight','트릭스터 · 학지운','강렬한,광기,캐릭터',true],
  ['manju','게임','쿠키런: 킹덤','만쥬맛 쿠키','개성 있는,코믹,캐릭터',true],
  ['tuxedo','애니·특촬','달의 요정 세일러문','턱시도 가면','부드러운,로맨틱,청년',true],
  ['buggy','애니·특촬','원피스','버기','광기,코믹,악역',false],
  ['shinchan','애니·특촬','짱구는 못말려','어른 맹구','캐릭터,코믹',false],
  ['warrior','게임','카오스 온라인','강인한 전사','강렬한,중저음,전사',false],
  ['monster','게임','하스스톤','괴물 캐릭터','괴물,거친,강렬한',false],
  ['ranger','애니·특촬','파워레인저','특촬 캐릭터 더빙','청년,캐릭터,액션',false],
  ['fairytail','애니·특촬','페어리 테일','묵직하고 압도적인 캐릭터','중저음,강렬한,카리스마',false],
  ['nintendo','광고','Nintendo Switch','TVCM','밝은,경쾌한,친근한',true],
  ['somersby','광고','써머스비','TVCM','싱그러운,밝은,자연스러운',false],
  ['adidas','광고','아디다스','스포츠 광고','에너지,호흡,청년',false],
  ['maxim','광고','맥심','TVCM','자연스러운,청년,편안한',false],
  ['posco','광고','포스코','TVCM','단단한,결의,중저음',false],
  ['toyota','광고','토요타','TVCM','광고,브랜드',false],
  ['pokemon','광고','포켓몬 놀이공원','피카츄 롤러코스터 TVCM','밝은,경쾌한,장난감',false],
  ['mbc','내레이션','MBC 다큐스페셜','방송 다큐멘터리','차분한,신뢰감,다큐',true],
  ['kakaogames','내레이션','카카오게임즈','기업·브랜드 내레이션','청년,신뢰감,또렷한',false],
  ['canon','내레이션','캐논','제품 소개 내레이션','편안한,자연스러운,담백한',false],
  ['dad','내레이션','아빠랑','서비스 소개','다정한,따뜻한,친근한',false],
  ['ytn','내레이션','YTN 캠페인','캠페인 내레이션','차분한,메시지,신뢰감',false],
  ['disney','방송 스팟','디즈니 주니어','모험을 떠나는 느낌','모험,경쾌한,에너지',false],
  ['disney-play','방송 스팟','디즈니 주니어','발랄한 애니메이션 스팟','발랄한,친근한,밝은',false],
  ['baemin','ARS','배달의민족','전화 안내 음성','친근한,또렷한,안내',false]
].map(([id, category, title, role, tags, featured]) => ({
  id, category, title, role, tags: tags.split(','), featured,
  src: `media/${id}.mp3`, image: `images/${id}.jpg`
}));
