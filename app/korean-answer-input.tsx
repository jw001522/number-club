"use client";
import {useRef, type ChangeEvent} from 'react';
import {toKorean} from '../lib/korean-input';

export function KoreanAnswerInput({value,onChange,disabled,automatic=true}:{value:string;onChange:(value:string)=>void;disabled:boolean;automatic?:boolean}) {
 const composing=useRef(false);
 function update(input:HTMLInputElement,convert:boolean) {
  const raw=input.value, caret=input.selectionStart??raw.length;
  const next=convert?toKorean(raw):raw;
  onChange(next);
  if(next!==raw){const position=toKorean(raw.slice(0,caret)).length;requestAnimationFrame(()=>{if(document.activeElement===input)input.setSelectionRange(position,position)});}
 }
 return <input aria-label="선수 이름" lang="ko" inputMode="text" autoFocus autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="send" placeholder="선수 이름을 입력하세요" value={value} disabled={disabled} maxLength={30}
  onCompositionStart={()=>{composing.current=true}}
  onCompositionEnd={e=>{composing.current=false;update(e.currentTarget,automatic)}}
  onKeyDown={e=>{if(e.key==='Enter'&&(composing.current||e.nativeEvent.isComposing||e.keyCode===229))e.preventDefault()}}
  onChange={(e:ChangeEvent<HTMLInputElement>)=>update(e.currentTarget,automatic&&!composing.current)}/>;
}
