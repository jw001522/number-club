"use client";

import { useId } from 'react';

type JacketDesign = {
  fabric: string;
  shade: string;
  sleeve?: string;
  rib: string;
  lettering: string;
  wordmark: string;
  collar: 'stand' | 'ribbed';
  closure: 'zip' | 'snap';
  chestBand?: string;
  piping?: string;
  pockets?: string;
  patch?: string;
  script?: boolean;
};

const designs: Record<string, JacketDesign> = {
  HT: { fabric: '#2d3439', shade: '#1c2127', rib: '#f02e48', lettering: '#fff5ef', wordmark: 'KIA', collar: 'ribbed', closure: 'zip', piping: '#b62038', pockets: '#ff3b53', patch: '#b72137' },
  OB: { fabric: '#242b3d', shade: '#131925', sleeve: '#f0eedf', rib: '#f8f5ec', lettering: '#fdf6ec', wordmark: 'D', collar: 'ribbed', closure: 'snap', pockets: '#f0eedf', patch: '#c42438' },
  LT: { fabric: '#252c3d', shade: '#131823', sleeve: '#273345', rib: '#f71e40', lettering: '#f3faff', wordmark: 'G', collar: 'ribbed', closure: 'snap', piping: '#dce6ef', patch: '#b4273b' },
  SS: { fabric: '#2357ca', shade: '#143392', sleeve: '#c6c9d1', rib: '#2c59c0', lettering: '#f4f7ff', wordmark: 'Lions', collar: 'stand', closure: 'zip', script: true },
  SK: { fabric: '#1d292e', shade: '#0b141a', sleeve: '#eae4d0', rib: '#f3ebd6', lettering: '#fff5dc', wordmark: 'INCHEON', collar: 'ribbed', closure: 'snap' },
  NC: { fabric: '#263c56', shade: '#142439', rib: '#70d7ed', lettering: '#e9faff', wordmark: 'NC DINOS', collar: 'ribbed', closure: 'snap' },
  LG: { fabric: '#2a2930', shade: '#151418', sleeve: '#af1538', rib: '#e7274e', lettering: '#fff5f6', wordmark: 'TWINS', collar: 'stand', closure: 'zip', chestBand: '#f7f3ee', patch: '#b61935' },
  KT: { fabric: '#313337', shade: '#1b1c20', rib: '#f5f3ee', lettering: '#fffdfa', wordmark: 'KT WIZ', collar: 'stand', closure: 'zip', script: true },
  WO: { fabric: '#743a48', shade: '#4c212e', sleeve: '#363238', rib: '#9c5966', lettering: '#f4d6a2', wordmark: 'HEROES', collar: 'ribbed', closure: 'snap', pockets: '#362e32', patch: '#5a2836' },
  HH: { fabric: '#24364e', shade: '#111e31', rib: '#f8f3e8', lettering: '#fffafa', wordmark: 'Eagles', collar: 'stand', closure: 'zip', script: true },
};

const silhouette = 'M149 50Q200 59 251 50L303 68Q328 76 341 98Q359 154 363 221L379 361Q361 382 328 378L302 281Q297 320 305 366Q274 388 200 390Q126 388 95 366Q103 320 98 281L72 378Q39 382 21 361L37 221Q41 154 59 98Q72 76 97 68Z';
const sleevePanels = 'M0 47H134Q101 101 98 174L98 281L79 398H0ZM400 47H266Q299 101 302 174L302 281L321 398H400Z';
const seams = 'M134 62Q103 104 98 174L98 279M266 62Q297 104 302 174L302 279';
const ribbing = [
  'M19 356Q46 371 74 368M381 356Q354 371 326 368M95 368Q200 402 305 368',
  'M20 350Q47 365 76 362M380 350Q353 365 324 362M93 361Q200 392 307 361',
  'M19 357Q46 373 75 369M381 357Q354 373 325 369M93 369Q200 400 307 369',
];

export function JacketArtwork({ team, label, x, y, width, height }: {
  team: string; label?: string; x?: number; y?: number; width?: number; height?: number;
}) {
  const uid = useId();
  const design = designs[team];
  const ribbed = design.collar === 'ribbed';
  const patchTextSize = design.wordmark.length === 1 ? 34 : design.wordmark.length > 4 ? 11 : 15;
  const id = (part: string) => `${uid}-${part}`;

  return (
    <svg viewBox="0 0 400 430" x={x} y={y} width={width} height={height}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <clipPath id={id('body')}><path d={silhouette} /></clipPath>
        <linearGradient id={id('fabric')} x2="1" y2=".18">
          <stop stopColor={design.shade} />
          <stop offset=".25" stopColor={design.fabric} />
          <stop offset=".73" stopColor={design.fabric} />
          <stop offset="1" stopColor={design.shade} />
        </linearGradient>
        <linearGradient id={id('sleeve-shadow')} x2="1" y2=".4">
          <stop stopColor="#08131e" stopOpacity=".24" />
          <stop offset=".22" stopColor="#08131e" stopOpacity="0" />
          <stop offset=".78" stopColor="#08131e" stopOpacity="0" />
          <stop offset="1" stopColor="#08131e" stopOpacity=".27" />
        </linearGradient>
        <filter id={id('shadow')} x="-15%" y="-10%" width="130%" height="130%">
          <feDropShadow dx="0" dy="9" stdDeviation="7" floodColor="#071322" floodOpacity=".33" />
        </filter>
      </defs>
      <g filter={label ? `url(#${id('shadow')})` : undefined}>
        <path d={silhouette} fill={`url(#${id('fabric')})`} />
        <g clipPath={`url(#${id('body')})`}>
          <path d={sleevePanels} fill={design.sleeve ?? design.fabric} />
          <path d={sleevePanels} fill={`url(#${id('sleeve-shadow')})`} />
          {design.chestBand && <path d="M54 122Q135 77 200 106Q265 77 346 122L352 148Q256 113 200 135Q144 113 48 148Z" fill={design.chestBand} />}
          {design.piping && <path d="M145 57L103 72Q77 81 61 104M255 57L297 72Q323 81 339 104" fill="none" stroke={design.piping} strokeWidth="3" />}
          <path d={seams} fill="none" stroke="#0b1522" strokeOpacity=".28" strokeWidth="2" />
          <path d={ribbing[0]} fill="none" stroke={design.shade} strokeWidth="30" />
          <path d={ribbing[1] + ribbing[2]} fill="none" stroke={design.rib} strokeWidth="4" />
          <path d="M131 260L117 313M269 260L283 313" fill="none" stroke={design.pockets ?? design.shade} strokeWidth="7" strokeLinecap="round" />
        </g>
        {ribbed ? (
          <>
            <path d="M146 43Q168 50 200 50T254 43L253 61Q235 85 200 105Q165 85 147 61Z" fill={design.shade} />
            <path d="M148 51Q161 74 200 97Q239 74 252 51M149 61Q169 85 200 102Q231 85 251 61"
              fill="none" stroke={design.rib} strokeWidth="3" />
          </>
        ) : <path d="M149 60L152 43Q200 50 248 43L251 60Q246 87 200 94Q154 87 149 60Z" fill={design.fabric} stroke={design.shade} strokeWidth="2" />}
        {design.closure === 'zip' ? (
          <>
            <path d="M200 89V382" fill="none" stroke={design.shade} strokeWidth="5" />
            <path d="M200 93V109" stroke={design.rib} strokeWidth="3" strokeLinecap="round" />
          </>
        ) : (
          <>
            <path d="M200 101V387" stroke={design.shade} strokeWidth="13" />
            {[112, 165, 218, 271, 324, 372].map(row => (
              <circle key={row} cx="200" cy={row} r="3.7" fill={design.rib} />
            ))}
          </>
        )}
        {design.patch ? (
          <g>
            <path d="M233 124H277V153Q271 169 255 176Q239 169 233 153Z" fill={design.patch} stroke={design.lettering} strokeWidth="1.6" />
            <text x="255" y={design.wordmark.length === 1 ? 160 : 155} textAnchor="middle"
              fontFamily="DM Sans, sans-serif" fontWeight="900" fontSize={patchTextSize} fill={design.lettering}>{design.wordmark}</text>
          </g>
        ) : (
          <text x="200" y="187" textAnchor="middle" fontFamily={design.script ? 'Georgia, serif' : 'DM Sans, sans-serif'}
            fontSize={design.script ? '53' : '34'} fontStyle={design.script ? 'italic' : undefined} fontWeight="900"
            fill={design.lettering} stroke={design.shade} strokeWidth="2" paintOrder="stroke">{design.wordmark}</text>
        )}
      </g>
    </svg>
  );
}
