import {CLUBS, SHOP_ITEMS, outfitById, separatedUniforms} from './shop.js';
export class WardrobeError extends Error {}
const initial=JSON.stringify({owned:[],equipped:'basic',equippedVariant:'home',spent:0});
const key=id=>`wardrobe:${id}`;
const retiredTrainingIds = new Set(CLUBS.map(club => `${club.id}-training`));
const formerTrainingPrice = 120;

// Ownership, cumulative spending and equipped item share one CAS-protected row.
// The conditional UPDATE checks earned currency inside the same SQLite statement.
export async function readWardrobe(db,id){
 await db.prepare('INSERT OR IGNORE INTO game_data(key,value,updated_at) VALUES(?,?,?)').bind(key(id),initial,Date.now()).run();
 for(let attempt=0;attempt<8;attempt++){
  const row=await db.prepare('SELECT value, (SELECT COALESCE(SUM(reward),0) FROM records WHERE player_id=?) AS earned FROM game_data WHERE key=?').bind(id,key(id)).first();
  const state=JSON.parse(row.value);
  const retired = new Set(state.owned.filter(itemId => retiredTrainingIds.has(itemId)));
  const equippedItem = outfitById(state.equipped, state.equippedVariant);
  const ownedBundles = state.owned.some(itemId => separatedUniforms(itemId));
  const equippedVariant = equippedItem.variant === 'alternate' ? 'alternate' : 'home';
  if (!retired.size && !ownedBundles && equippedItem.id === state.equipped) {
   return {...state,equippedVariant,balls:row.earned-state.spent,raw:row.value};
  }

  // Existing bundle buyers own both designs. Preserve their equipped design
  // while normalizing retired training outfits and restoring their purchase cost.
  const next = {
   ...state,
   owned: [...new Set(state.owned.filter(itemId => !retired.has(itemId))
    .flatMap(itemId => separatedUniforms(itemId) ?? [itemId]))],
   equipped: equippedItem.id,
   equippedVariant,
   spent: Math.max(0, state.spent - retired.size * formerTrainingPrice),
  };
  const raw = JSON.stringify(next);
  const result = await db.prepare('UPDATE game_data SET value=?,updated_at=? WHERE key=? AND value=?')
   .bind(raw,Date.now(),key(id),row.value).run();
  if (result.meta.changes) return {...next,balls:row.earned-next.spent,raw};
 }
 throw new WardrobeError('다른 의상 요청을 처리 중입니다. 다시 시도해 주세요.');
}
export async function changeWardrobe(db,id,action,itemId,variant='home'){
 if(!['purchase','equip'].includes(action))throw new WardrobeError('올바른 의상 작업을 선택해 주세요.');
 if(action==='equip'&&!['home','alternate'].includes(variant))throw new WardrobeError('올바른 유니폼 디자인을 선택해 주세요.');
 const legacy = action === 'equip' ? separatedUniforms(itemId) : undefined;
 const selectedId = legacy ? legacy[variant === 'alternate' ? 1 : 0] : itemId;
 const item=SHOP_ITEMS.find(item=>item.id===selectedId);
 if(!item&&!(action==='equip'&&selectedId==='basic'))throw new WardrobeError('판매 중인 의상을 선택해 주세요.');
 for(let attempt=0;attempt<8;attempt++){
  const state=await readWardrobe(db,id);
  if(action==='purchase'&&state.owned.includes(selectedId))return {alreadyOwned:true};
  if(action==='purchase'&&state.balls<item.price)throw new WardrobeError('볼이 부족합니다. 경기를 마치고 볼을 모아 주세요.');
  if(action==='equip'&&selectedId!=='basic'&&!state.owned.includes(selectedId))throw new WardrobeError('보유한 의상만 착용할 수 있습니다.');
  const next={
   owned:action==='purchase'?[...state.owned,selectedId]:state.owned,
   equipped:action==='equip'?selectedId:state.equipped,
   equippedVariant:action==='equip'?(item?.variant ?? 'home'):state.equippedVariant,
   spent:state.spent+(action==='purchase'?item.price:0),
  };
  const result=await db.prepare('UPDATE game_data SET value=?,updated_at=? WHERE key=? AND value=? AND (SELECT COALESCE(SUM(reward),0) FROM records WHERE player_id=?)>=?').bind(JSON.stringify(next),Date.now(),key(id),state.raw,id,next.spent).run();
  if(result.meta.changes)return {alreadyOwned:false};
 }
 throw new WardrobeError('다른 의상 요청을 처리 중입니다. 다시 시도해 주세요.');
}
