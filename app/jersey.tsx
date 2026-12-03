"use client";

import { useId } from 'react';
import { layoutJerseyMarking } from './jersey-marking';

export type UniformVariant = 'home' | 'alternate';

type Palette = {
  fabric: string;
  shade: string;
  marking: string;
  nameInk?: string;
  outline?: string;
  collar?: string;
  cuffs?: string;
  panel?: string;
  pinstripes?: string;
};

type Uniform = {
  name: string;
  cut: 'classic' | 'narrow' | 'wide';
  detail?: 'shoulder' | 'side' | 'wedge' | 'sleeve';
  doubleCuffs?: boolean;
  home: Palette;
  alternate: Palette;
};

// The references show the front. Carry the visible fabric, trim, and panels
// around to the back, where the game renders names and numbers independently.
const uniforms: Record<string, Uniform> = {
  LG: {
    name: 'LG 트윈스', cut: 'classic', detail: 'shoulder',
    home: { fabric: '#f8f8fa', shade: '#dce0e8', marking: '#cf123f', nameInk: '#27212a', outline: '#21212a', collar: '#f8f8fa', panel: '#24232b', pinstripes: '#292331' },
    alternate: { fabric: '#252529', shade: '#111115', marking: '#ed1a48', nameInk: '#f8f8fa', outline: '#f8f8fa', collar: '#1c1c20', panel: '#f0f1f4' },
  },
  OB: {
    name: '두산 베어스', cut: 'narrow', detail: 'side',
    home: { fabric: '#f7f8f9', shade: '#dadee3', marking: '#bf2334', nameInk: '#15213b', outline: '#15213b', panel: '#141f33' },
    alternate: { fabric: '#182337', shade: '#0c1422', marking: '#fbfbfc', outline: '#a83444', panel: '#e0e4ec' },
  },
  KT: {
    name: 'KT 위즈', cut: 'narrow',
    home: { fabric: '#f6f7fa', shade: '#dce1eb', marking: '#18191c', outline: '#bd1430', cuffs: '#202124' },
    alternate: { fabric: '#1f2022', shade: '#111113', marking: '#f8f8fa', outline: '#d3223d', cuffs: '#eff0f2' },
  },
  SK: {
    name: 'SSG 랜더스', cut: 'wide',
    home: { fabric: '#f8f8fb', shade: '#e2e3eb', marking: '#d50727', nameInk: '#222128', outline: '#211720', collar: '#d50727', cuffs: '#d50727' },
    alternate: { fabric: '#d80724', shade: '#a90019', marking: '#fffafb', outline: '#911626', collar: '#fffafb', cuffs: '#fffafb' },
  },
  NC: {
    name: 'NC 다이노스', cut: 'narrow', detail: 'side',
    home: { fabric: '#fafbfc', shade: '#e2e5ed', marking: '#203e63', outline: '#c5a575', cuffs: '#ad8f68', panel: '#193655' },
    alternate: { fabric: '#1c3854', shade: '#0f273e', marking: '#ead5ac', nameInk: '#f8f8fc', outline: '#fcf1d8', cuffs: '#bf9f73', panel: '#41607c' },
  },
  HT: {
    name: 'KIA 타이거즈', cut: 'wide', detail: 'wedge',
    home: { fabric: '#f6f6f7', shade: '#dadce0', marking: '#191a1e', outline: '#bd1832', panel: '#c91835' },
    alternate: { fabric: '#222226', shade: '#121215', marking: '#f9f9fa', outline: '#ab1730', panel: '#cd182f' },
  },
  LT: {
    name: '롯데 자이언츠', cut: 'classic', detail: 'sleeve',
    home: { fabric: '#faf8ef', shade: '#e5e2d7', marking: '#c72131', nameInk: '#202c49', outline: '#f8f4eb', panel: '#202c49' },
    alternate: { fabric: '#242e47', shade: '#151e33', marking: '#fa525b', nameInk: '#f9f5ec', outline: '#11182b', panel: '#526788' },
  },
  SS: {
    name: '삼성 라이온즈', cut: 'narrow', doubleCuffs: true,
    home: { fabric: '#f8fbff', shade: '#e0e9f1', marking: '#0955ad', outline: '#2e4781', collar: '#1458aa', cuffs: '#1458aa' },
    alternate: { fabric: '#0959bb', shade: '#063a86', marking: '#fff', outline: '#9aadd0', collar: '#f4f8ff', cuffs: '#f4f8ff' },
  },
  HH: {
    name: '한화 이글스', cut: 'classic',
    home: { fabric: '#f6f7fc', shade: '#dce0ee', marking: '#221b18', outline: '#e35619' },
    alternate: { fabric: '#ff6a1a', shade: '#dc4108', marking: '#231c1b', outline: '#fff1e4' },
  },
  WO: {
    name: '키움 히어로즈', cut: 'narrow',
    home: { fabric: '#faf9fc', shade: '#e5e3ea', marking: '#731b40', collar: '#711c3c', cuffs: '#711c3c' },
    alternate: { fabric: '#70243e', shade: '#471026', marking: '#fff5fa', outline: '#b65d83', collar: '#d6a6ba', cuffs: '#d6a6ba' },
  },
};

export function uniformLabels(team?: string) {
  return team === 'HH' ? ['평일 홈', '주말 홈'] : ['홈', '원정'];
}

const silhouettes = {
  classic: 'M143 43 Q171 54 200 54T257 43L310 61Q332 68 347 92L382 149Q350 172 310 180L300 159Q296 248 307 365Q266 390 200 390T93 365Q104 248 100 159L90 180Q50 172 18 149L53 92Q68 68 90 61Z',
  narrow: 'M143 43Q171 54 200 54T257 43L307 61Q328 69 341 94L374 151Q346 169 308 173L298 154Q297 251 304 365Q273 388 200 391Q127 388 96 365Q103 251 102 154L92 173Q54 169 26 151L59 94Q72 69 93 61Z',
  wide: 'M143 43Q171 54 200 54T257 43L317 60L391 117L361 178Q341 184 307 178L299 154Q294 254 309 360Q280 392 200 392T91 360Q106 254 101 154L93 178Q59 184 39 178L9 117L83 60Z',
};

// Cuff lines follow the angle and width of each sleeve cut.
const cuffs = {
  classic: ['M18 142Q52 167 91 174M382 142Q348 167 309 174', 'M22 135Q54 159 93 167M378 135Q346 159 307 167'],
  narrow: ['M27 145Q57 164 94 168M373 145Q343 164 306 168', 'M31 139Q60 157 96 161M369 139Q340 157 304 161'],
  wide: ['M13 122L44 178M387 122L356 178', 'M18 119L50 179M382 119L350 179'],
};

function TeamPanels({ uniform, palette }: { uniform: Uniform; palette: Palette }) {
  if (!palette.panel) return null;
  const color = palette.panel;
  switch (uniform.detail) {
    case 'shoulder':
      return <path d="M145 45L94 65Q74 73 59 96L29 152M140 51L96 70Q77 78 64 100L35 156M255 45L306 65Q326 73 341 96L371 152M260 51L304 70Q323 78 336 100L365 156" fill="none" stroke={color} strokeWidth="2.6" />;
    case 'side':
      return <path d="M100 159Q112 219 108 272L104 377L85 369L88 203ZM300 159Q288 219 292 272L296 377L315 369L312 203Z" fill={color} />;
    case 'wedge':
      return <path d="M98 174Q113 219 165 387L83 380ZM302 174Q287 219 235 387L317 380Z" fill={color} />;
    case 'sleeve':
      // The sleeve shown on the left in the front photo is on the right in this rear view.
      return <path d="M369 83L296 133M380 112L300 166M391 140L321 189" fill="none" stroke={color} strokeWidth="13" />;
  }
}

type JerseyProps = {
  number?: string;
  name?: string;
  team?: string;
  variant?: UniformVariant;
};

export function Jersey(props: JerseyProps) {
  return <div className="jersey stitched-jersey modern-jersey"><JerseyArtwork {...props} /></div>;
}

export function JerseyArtwork({
  number = '23', name = '', team = 'OB', variant = 'home',
  front, x, y, width, height,
}: JerseyProps & { front?: string; x?: number; y?: number; width?: number; height?: number }) {
  const uid = useId();
  const uniform = uniforms[team] ?? uniforms.OB;
  const palette = uniform[variant];
  const label = uniformLabels(team)[variant === 'home' ? 0 : 1];
  const shirt = silhouettes[uniform.cut];
  const [cuffEdge, cuffInset] = cuffs[uniform.cut];
  const marking = layoutJerseyMarking(team, name, number);

  return (
      <svg viewBox="0 0 400 430" x={x} y={y} width={width} height={height}
        aria-hidden={front ? true : undefined} role={front ? undefined : 'img'}
        aria-label={front ? undefined : `${uniform.name} ${label} 유니폼 뒷면, 등번호 ${number}${name ? ', ' + name : ''}`}>
        <defs>
          <linearGradient id={uid + '-fabric'} x2="1" y2=".06">
            <stop stopColor={palette.shade} />
            <stop offset=".23" stopColor={palette.fabric} />
            <stop offset=".72" stopColor={palette.fabric} />
            <stop offset="1" stopColor={palette.shade} />
          </linearGradient>
          <pattern id={uid + '-pinstripes'} width="16" height="16" patternUnits="userSpaceOnUse">
            <path d="M8 0V16" stroke={palette.pinstripes} strokeWidth="1.35" />
          </pattern>
          <clipPath id={uid + '-shirt'}><path d={shirt} /></clipPath>
          <filter id={uid + '-shadow'} x="-15%" y="-10%" width="130%" height="130%">
            <feDropShadow dx="0" dy="9" stdDeviation="7" floodColor="#071322" floodOpacity=".33" />
          </filter>
        </defs>
        <g filter={`url(#${uid}-shadow)`}>
          <path d={shirt} fill={`url(#${uid}-fabric)`} />
          <g clipPath={`url(#${uid}-shirt)`}>
            {palette.pinstripes && <path d={shirt} fill={`url(#${uid}-pinstripes)`} />}
            <g transform={front ? 'translate(400 0) scale(-1 1)' : undefined}>
              <TeamPanels uniform={uniform} palette={palette} />
            </g>
            {palette.cuffs && <path d={cuffEdge} fill="none" stroke={palette.cuffs} strokeWidth={uniform.doubleCuffs ? 2.8 : 4.5} />}
            {uniform.doubleCuffs && <path d={cuffInset} fill="none" stroke={palette.cuffs} strokeWidth="2.2" />}
            <path d="M95 69Q117 98 100 157M305 69Q283 98 300 157M101 359Q200 395 299 359" fill="none" stroke="#0b1220" strokeOpacity=".12" strokeWidth="1.5" />
          </g>
          <path d="M143 43Q171 54 200 54T257 43L255 50Q228 62 200 62T145 50Z" fill={palette.collar ?? palette.fabric} />
          {uniform.doubleCuffs && <path d="M147 46Q172 57 200 57T253 46" fill="none" stroke={palette.fabric} strokeWidth="1.6" />}
          {front ? (
            <g>
              <path d="M203 65V376" stroke="#142639" strokeWidth="3" opacity=".24" />
              {[112, 162, 212, 262, 312, 362].map(y => (
                <circle key={y} cx="200" cy={y} r="4" fill={palette.shade} stroke="#142639" strokeOpacity=".18" />
              ))}
              <text x="200" y="197" textAnchor="middle" fontFamily="DM Sans, sans-serif" fontSize="47"
                fontWeight="900" fill={palette.marking} stroke={palette.outline} strokeWidth="2.5"
                paintOrder="stroke">{front}</text>
            </g>
          ) : <g textAnchor="middle" paintOrder="stroke" fill={palette.marking} strokeLinejoin="round">
            {name && (
              <text className="jersey-player-marking" x="200" y="144" style={marking.name.style}
                fill={palette.nameInk ?? palette.marking} fontSize={marking.name.fontSize}
                stroke={palette.pinstripes ? palette.fabric : undefined} strokeWidth="3"
                textLength={marking.name.textLength} lengthAdjust="spacingAndGlyphs">{name}</text>
            )}
            <text className="jersey-number-marking" x="200" y={marking.number.baseline}
              style={marking.number.style} fontSize={marking.number.fontSize}
              transform={marking.number.transform}
              textLength={marking.number.textLength} lengthAdjust="spacingAndGlyphs"
              stroke={palette.outline} strokeWidth={marking.number.outline}>{number}</text>
          </g>}
        </g>
      </svg>
  );
}
