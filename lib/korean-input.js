// Two-set Korean keyboard fallback. Native IME composition is handled by the input.
const initials = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
const vowels = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'];
const finals = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
const keys = Object.fromEntries([... 'rRseEfaqQtTdwWczxvgkoiOjpuPhynbml'].map((k,i)=>[k,[...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎㅏㅐㅑㅒㅓㅔㅕㅖㅗㅛㅜㅠㅡㅣ'][i]]));
const pairs = {'ㅗㅏ':'ㅘ','ㅗㅐ':'ㅙ','ㅗㅣ':'ㅚ','ㅜㅓ':'ㅝ','ㅜㅔ':'ㅞ','ㅜㅣ':'ㅟ','ㅡㅣ':'ㅢ','ㄱㅅ':'ㄳ','ㄴㅈ':'ㄵ','ㄴㅎ':'ㄶ','ㄹㄱ':'ㄺ','ㄹㅁ':'ㄻ','ㄹㅂ':'ㄼ','ㄹㅅ':'ㄽ','ㄹㅌ':'ㄾ','ㄹㅍ':'ㄿ','ㄹㅎ':'ㅀ','ㅂㅅ':'ㅄ'};
const split = Object.fromEntries(Object.entries(pairs).map(([a,b])=>[b,a]));

export function toKorean(text) {
  if (!/[a-z]/i.test(text)) return text;
  const tokens = [];
  for (const ch of text) {
    const code = ch.charCodeAt(0)-0xac00;
    if (code>=0 && code<11172) {
      tokens.push(initials[Math.floor(code/588)], ...[...(split[vowels[Math.floor(code%588/28)]]||vowels[Math.floor(code%588/28)])]);
      if (code%28) tokens.push(...(split[finals[code%28]]||finals[code%28]));
    } else tokens.push(...(split[ch]||keys[ch]||keys[ch.toLowerCase()]||ch));
  }
  let out='', first='', vowel='', last='';
  const flush=()=>{out+=first&&vowel?String.fromCharCode(0xac00+initials.indexOf(first)*588+vowels.indexOf(vowel)*28+finals.indexOf(last)):first||vowel;first='';vowel='';last='';};
  for (const ch of tokens) {
    if (vowels.includes(ch)) {
      if (last) {
        const parts=split[last]||last;
        last=parts.length===2?parts[0]:'';
        flush(); first=parts[parts.length-1]; vowel=ch;
      } else if (vowel) {
        if(pairs[vowel+ch]) vowel=pairs[vowel+ch];
        else {flush();vowel=ch;}
      } else vowel=ch;
    } else if (initials.includes(ch)) {
      if(first&&vowel) {
        if(!last&&finals.includes(ch)) last=ch;
        else if(last&&pairs[last+ch]) last=pairs[last+ch];
        else {flush();first=ch;}
      } else {flush();first=ch;}
    } else {flush();out+=ch;}
  }
  flush(); return out;
}
