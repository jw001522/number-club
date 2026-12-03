const spokenClubNames = { HT:'기아', SK:'에스에스지', NC:'엔씨', LG:'엘지', KT:'케이티' };
const koreanClubCollator = new Intl.Collator('ko');

export function compareClubNames(a, b) {
 return koreanClubCollator.compare(spokenClubNames[a.id] ?? a.name, spokenClubNames[b.id] ?? b.name);
}

export const CLUBS = [
 {id:'LG',name:'LG 트윈스',short:'LG',color:'#20212a',accent:'#e72e69'},
 {id:'OB',name:'두산 베어스',short:'두산',color:'#1b304e',accent:'#e94a5d'},
 {id:'KT',name:'KT 위즈',short:'KT',color:'#26272b',accent:'#ed3649'},
 {id:'SK',name:'SSG 랜더스',short:'SSG',color:'#c9223b',accent:'#fff5e9'},
 {id:'NC',name:'NC 다이노스',short:'NC',color:'#22435b',accent:'#d7b776'},
 {id:'HT',name:'KIA 타이거즈',short:'KIA',color:'#c9233d',accent:'#fff9ef'},
 {id:'LT',name:'롯데 자이언츠',short:'롯데',color:'#142d49',accent:'#79c5df'},
 {id:'SS',name:'삼성 라이온즈',short:'삼성',color:'#1766c6',accent:'#ecf5ff'},
 {id:'HH',name:'한화 이글스',short:'한화',color:'#ed6a25',accent:'#262a30'},
 {id:'WO',name:'키움 히어로즈',short:'키움',color:'#822441',accent:'#f8e8dc'},
].sort(compareClubNames);
export const BASIC_OUTFIT = {
 id:'basic', team:'', name:'클럽 기본복', kind:'basic', category:'basic', variant:'home',
 price:0, color:'#164d43', accent:'#efd08a', short:'NC',
};

function uniformItem(club, variant) {
 const home = variant === 'home';
 const label = club.id === 'HH' ? (home ? '평일 홈' : '주말 홈') : (home ? '홈' : '어웨이');
 return {
  id:`${club.id}-${home ? 'home' : 'away'}-uniform`,
  team:club.id, name:`${club.name} ${label} 유니폼`, kind:'uniform',
  category:home || club.id === 'HH' ? 'home' : 'away',
  variant, price:100, color:club.color, accent:club.accent, short:club.short,
 };
}

function jacketItem(club) {
 return {
  id:`${club.id}-jacket`, team:club.id, name:`${club.name} 잠바`, kind:'jacket', category:'jacket',
  variant:'home', price:200, color:club.color, accent:club.accent, short:club.short,
 };
}

export const SHOP_ITEMS = CLUBS.flatMap(club => [
 uniformItem(club, 'home'), uniformItem(club, 'alternate'), jacketItem(club),
]);

const legacyUniforms = new Map(CLUBS.map(club => [
 `${club.id}-uniform`, [`${club.id}-home-uniform`, `${club.id}-away-uniform`],
]));
export const separatedUniforms = id => legacyUniforms.get(id);

export function outfitById(id, previousVariant = 'home') {
 const legacy = separatedUniforms(id);
 const resolved = legacy ? legacy[previousVariant === 'alternate' ? 1 : 0] : id;
 return SHOP_ITEMS.find(item => item.id === resolved) ?? BASIC_OUTFIT;
}
