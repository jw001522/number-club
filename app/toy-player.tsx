"use client";

import { useId } from 'react';
import { outfitById } from '../lib/shop';
import { JacketArtwork } from './club-jacket';
import { JerseyArtwork, type UniformVariant } from './jersey';

const jacket = 'M88 120C74 118 62 124 55 139L40 185Q38 196 51 200Q61 201 66 188L77 160L75 208Q76 227 110 227Q144 227 145 208L143 160L154 188Q159 201 169 200Q182 196 180 185L165 139C158 124 146 118 132 120Q110 127 88 120Z';
const cap = 'M62 76Q61 29 110 28Q159 29 158 76Q112 59 62 76Z';

export function ToyPlayer({
  outfit = 'basic', variant = 'home', label = '야구 인형 캐릭터',
}: {
  outfit?: string; variant?: UniformVariant; label?: string;
}) {
  const item = outfitById(outfit, variant);
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;
  const uniform = item.kind === 'uniform';
  const teamJacket = item.kind === 'jacket';
  const uniformVariant = item.variant === 'alternate' ? 'alternate' : 'home';

  return (
    <svg className="toy-player" viewBox="0 0 220 300" role="img" aria-label={`${label}, ${item.name}`}>
      <defs>
        <radialGradient id={id('skin')} cx="32%" cy="24%" r="80%">
          <stop stopColor="#fffdf5" />
          <stop offset=".65" stopColor="#e7e7dc" />
          <stop offset="1" stopColor="#b6c1bd" />
        </radialGradient>
        <linearGradient id={id('shade')} x1="0" x2="1" y2=".6">
          <stop stopColor="#fff" stopOpacity=".23" />
          <stop offset=".46" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".25" />
        </linearGradient>
        <clipPath id={id('jacket')}><path d={jacket} /></clipPath>
      </defs>

      <ellipse cx="110" cy="278" rx="65" ry="12" fill="#123248" opacity=".14" />
      <path d="M79 205Q110 198 141 205L149 250Q152 266 136 269Q120 271 118 255L115 239Q110 228 105 239L102 255Q100 271 84 269Q68 266 71 250Z" fill={uniform ? '#e4eced' : '#24394f'} />
      {uniform ? (
        <path d="M78 220L76 252M142 220L144 252" stroke={item.color} strokeWidth="2.5" opacity=".7" />
      ) : <path d="M77 255H100M120 255H143" stroke="#e0c07a" strokeWidth="3" strokeLinecap="round" />}
      <ellipse cx="85" cy="265" rx="23" ry="13" fill="#20384a" />
      <ellipse cx="135" cy="265" rx="23" ry="13" fill="#20384a" />
      <path d="M67 268q18 7 36 0M117 268q18 7 36 0" fill="none" stroke="#e8efed" strokeWidth="4" strokeLinecap="round" />

      {uniform ? (
        <>
          <path d="M58 152L47 188M162 152L173 188" stroke={`url(#${id('skin')})`} strokeWidth="24" strokeLinecap="round" />
          <JerseyArtwork team={item.team} variant={uniformVariant} front={item.short} x={31} y={101} width={158} height={139} />
        </>
      ) : teamJacket ? (
        <>
          <ellipse cx="55" cy="223" rx="10" ry="13" fill={`url(#${id('skin')})`} />
          <ellipse cx="165" cy="223" rx="10" ry="13" fill={`url(#${id('skin')})`} />
          <JacketArtwork team={item.team} x={25} y={96} width={170} height={143} />
        </>
      ) : (
        <>
          <ellipse cx="49" cy="203" rx="14" ry="18" transform="rotate(12 49 203)" fill={`url(#${id('skin')})`} />
          <ellipse cx="171" cy="203" rx="14" ry="18" transform="rotate(-12 171 203)" fill={`url(#${id('skin')})`} />
          <path d={jacket} fill={item.color} />
          <g clipPath={`url(#${id('jacket')})`}>
            <path d="M36 116H82Q70 144 77 161L66 201H36ZM184 116H138Q150 144 143 161L154 201H184Z" fill="#f4e5c8" />
            <path d="M37 182L67 193M183 182L153 193M72 213Q110 224 148 213" fill="none" stroke={item.color} strokeWidth="10" />
            <path d="M37 184L67 195M183 184L153 195M72 215Q110 226 148 215" fill="none" stroke={item.accent} strokeWidth="2.7" />
            <path d="M110 132V221" stroke={item.accent} strokeWidth="2" />
            {[145, 164, 183, 201].map(y => <circle key={y} cx="114" cy={y} r="2.3" fill="#f4e5c8" />)}
            <path d="M127 151l11 10-11 10-11-10Z" fill={item.accent} />
            <circle cx="127" cy="161" r="3" fill={item.color} />
            <path d={jacket} fill={`url(#${id('shade')})`} />
          </g>
          <path d="M86 121q24 24 48 0" stroke={item.accent} strokeWidth="5" fill="none" />
        </>
      )}

      <ellipse cx="110" cy="83" rx="48" ry="48" fill={`url(#${id('skin')})`} />
      <path d={cap} fill={item.color} />
      <path d={cap} fill={`url(#${id('shade')})`} />
      <path d="M63 71Q110 57 157 71Q164 79 150 84Q110 73 70 84Q55 81 63 71Z" fill={item.team ? item.accent : '#d3a85e'} />
      <path d="M110 31v17" stroke="#ffffff30" strokeWidth="2" />
      {!item.team && <path d="M110 48l8 6-8 6-8-6Z" fill={item.accent} />}
      <ellipse cx="94" cy="97" rx="3" ry="4" fill="#354a53" />
      <ellipse cx="126" cy="97" rx="3" ry="4" fill="#354a53" />
    </svg>
  );
}
