"use client";

import { useEffect, useRef, useState } from 'react';
import { BASIC_OUTFIT, CLUBS, SHOP_ITEMS, outfitById } from '../lib/shop';
import { JacketArtwork } from './club-jacket';
import { Jersey } from './jersey';
import { ToyPlayer } from './toy-player';

type WardrobeAction = 'purchase' | 'equip';
type WardrobeProfile = { owned: string[]; equipped: string; balls: number };
type Outfit = ReturnType<typeof outfitById>;
const categories = [
  ['all', '전체'], ['home', '홈'], ['away', '어웨이'], ['jacket', '잠바'],
];

function OutfitArt({ item }: { item: Outfit }) {
  if (item.kind === 'uniform') {
    const variant = item.variant === 'alternate' ? 'alternate' : 'home';
    return <Jersey team={item.team} variant={variant} name="마킹 예시" number="23" />;
  }
  if (item.kind === 'jacket') {
    return <div className="outfit-jacket"><JacketArtwork team={item.team} label={`${item.name} 정면`} /></div>;
  }
  return <ToyPlayer outfit={item.id} />;
}

export function ClubWardrobe({
  view, profile, busy, onAction, onNavigate,
}: {
  view: 'shop' | 'locker';
  profile: WardrobeProfile | null;
  busy: boolean;
  onAction: (action: WardrobeAction, itemId: string) => Promise<unknown>;
  onNavigate: (view: string) => void;
}) {
  const equipped = profile?.equipped ?? 'basic';
  const owned = profile?.owned ?? [];
  const balls = profile?.balls ?? 0;
  const initialPreviewId = view === 'shop' && equipped === 'basic' ? SHOP_ITEMS[0].id : equipped;
  const [team, setTeam] = useState('all');
  const [category, setCategory] = useState('all');
  const [preview, setPreview] = useState(initialPreviewId);
  const [side, setSide] = useState<'product' | 'wear'>('product');
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState('');

  const previewPane = useRef<HTMLElement>(null);
  useEffect(() => setPreview(initialPreviewId), [initialPreviewId]);
  const purchase = pending ? outfitById(pending) : null;
  const available = view === 'shop' ? SHOP_ITEMS : [BASIC_OUTFIT, ...SHOP_ITEMS.filter(item => owned.includes(item.id))];
  const items = available.filter(item => (team === 'all' || item.team === team)
    && (category === 'all' || item.category === category));
  const selected = items.find(item => item.id === preview) ?? items[0];
  const previewActive = selected?.id === equipped;

  function select(id: string) {
    setPreview(id);
    setError('');
  }

  async function act(action: WardrobeAction, id: string) {
    setError('');
    try {
      await onAction(action, id);
      setPending(null);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : '다시 시도해 주세요.');
    }
  }

  return (
    <div className="page wardrobe-page">
      <div className="page-heading">
        <div><h1>{view === 'shop' ? '클럽 상점' : '락커룸'}</h1></div>
        <div className="wallet-chip"><span>보유 볼</span><strong>{balls.toLocaleString()} <small>볼</small></strong></div>
      </div>

      <div className="wardrobe-layout">
        <aside ref={previewPane} className="outfit-preview" aria-label="의상 미리보기">
          {selected ? <>
            <h2>{selected.name}</h2>
            <div className={`toy-stage ${side === 'product' && selected.kind !== 'basic' ? 'outfit-garment-stage' : ''}`}>
              {side === 'product' ? <OutfitArt item={selected} /> : <ToyPlayer outfit={selected.id} />}
            </div>
            {selected.kind !== 'basic' && (
              <div className="outfit-switch" role="group" aria-label="미리보기 방식">
                <button type="button" aria-pressed={side === 'product'} onClick={() => setSide('product')}>
                  {selected.kind === 'jacket' ? '잠바 정면' : '등판 마킹'}
                </button>
                <button type="button" aria-pressed={side === 'wear'} onClick={() => setSide('wear')}>착용 모습</button>
              </div>
            )}
            {view === 'locker' ? (
              <button className="button orange full" disabled={busy || !profile || previewActive}
                onClick={() => act('equip', selected.id)}>
                {previewActive ? '착용 중' : '이 옷 입기'}
              </button>
            ) : <button className="button outline full" onClick={() => onNavigate('locker')}>내 락커룸 열기</button>}
          </> : <p>미리 볼 의상이 없어요.</p>}
        </aside>

        <section className="outfit-collection" aria-label={view === 'shop' ? '판매 의상' : '보유 의상'}>
          <div className="outfit-filters">
            <div className="outfit-kind" role="group" aria-label="의상 종류">
              {categories.map(([id, label]) => (
                <button key={id} type="button" aria-pressed={category === id}
                  onClick={() => { setCategory(id); setSide('product'); }}>{label}</button>
              ))}
            </div>
            <label>구단
              <select value={team} onChange={event => setTeam(event.target.value)}>
                <option value="all">모든 구단</option>
                {CLUBS.map(club => <option key={club.id} value={club.id}>{club.name}</option>)}
              </select>
            </label>
          </div>
          {error && !pending && <p className="form-error" role="alert">{error}</p>}
          <div className="outfit-grid">
            {items.map(item => {
              const have = item.id === 'basic' || owned.includes(item.id);
              const active = item.id === equipped;
              const chosen = item.id === selected?.id;
              return (
                <article className={`outfit-card ${chosen ? 'preview-selected' : ''}`} key={item.id}>
                  <button className={`outfit-display ${item.kind !== 'basic' ? 'outfit-garment-display' : ''}`}
                    aria-label={`${item.name} 미리보기`} aria-pressed={chosen} onClick={() => {
                      select(item.id);
                      if (window.matchMedia('(max-width:650px)').matches) previewPane.current?.scrollIntoView({ block: 'start' });
                    }}>
                    <OutfitArt item={item} />
                    {have && <span>{active ? '착용 중' : '보유 중'}</span>}
                  </button>
                  <div className="outfit-card-info">
                    <h3>{item.name}</h3>
                    {view === 'shop' ? (
                      <button className={`button ${have ? 'outline' : 'navy'}`}
                        disabled={busy || !profile || have || balls < item.price}
                        onClick={() => { select(item.id); setPending(item.id); }}>
                        {have ? '보유 중' : `${item.price}볼 · ${balls < item.price ? '볼 부족' : '구매'}`}
                      </button>
                    ) : (
                      <button className={`button ${active ? 'outline' : 'navy'}`}
                        disabled={busy || !profile || active}
                        onClick={() => { select(item.id); void act('equip', item.id); }}>
                        {active ? '착용 중' : '입기'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          {!items.length && <div className="empty-state"><h3>선택한 조건에 맞는 의상이 없어요.</h3>
            {view === 'locker' && <button className="button navy" onClick={() => onNavigate('shop')}>상점으로</button>}</div>}
          <p className="fine-print">유니폼과 잠바는 각각 구매합니다. 의상 변경은 방에서 나온 뒤 가능합니다.</p>
        </section>
      </div>

      {purchase && <div className="modal-backdrop">
        <section className="modal purchase-modal" role="dialog" aria-modal="true" aria-labelledby="purchase-title">
          <h2 id="purchase-title">{purchase.name} 구매</h2>
          <div className="purchase-price"><span>사용할 볼</span><strong>{purchase.price}볼</strong></div>
          <div className="purchase-price"><span>구매 후 잔액</span><strong>{(balls - purchase.price).toLocaleString()}볼</strong></div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="purchase-actions">
            <button className="button outline" disabled={busy} onClick={() => setPending(null)}>취소</button>
            <button className="button orange" disabled={busy || balls < purchase.price}
              onClick={() => act('purchase', purchase.id)}>{busy ? '구매 중…' : `${purchase.price}볼로 구매`}</button>
          </div>
        </section>
      </div>}
    </div>
  );
}
