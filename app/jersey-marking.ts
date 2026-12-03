type Face = {
  family: string;
  weight: number;
};

type NameFace = Face & {
  size: number;
  width: number;
  tracking: number;
};

type NumberFace = Face & {
  capHeight: number;
  height: number;
  digitWidth: number;
  outline: number;
  slant?: number;
};

type TeamMarking = { name: NameFace; number: NumberFace };

const dohyeon: Face = { family: '"Do Hyeon", sans-serif', weight: 400 };
const block: Face = { family: '"Jersey Black Han", "Do Hyeon", sans-serif', weight: 400 };
const gothic: Face = { family: '"Noto Sans KR", "Do Hyeon", sans-serif', weight: 900 };

// Game lettering based on each team's visible proportions, corners and trim.
// capHeight is the digit's height relative to the font's em, so different
// font families can occupy the intended amount of room on the same jersey.
const markings: Record<string, TeamMarking> = {
  LG: {
    name: { ...gothic, size: 35, width: .86, tracking: 7.5 },
    number: { family: 'Teko', weight: 600, capHeight: .644, height: 116, digitWidth: 73, outline: 6 },
  },
  OB: {
    name: { ...dohyeon, size: 38, width: .9, tracking: 9 },
    number: { family: 'Number Club Varsity', weight: 400, capHeight: .75, height: 111, digitWidth: 77, outline: 5.5 },
  },
  KT: {
    name: { ...gothic, size: 35, width: .81, tracking: 7.5 },
    number: { family: 'Barlow Condensed', weight: 800, capHeight: .712, height: 111, digitWidth: 77, outline: 6, slant: -7 },
  },
  SK: {
    name: { ...block, size: 37, width: .8, tracking: 8.5 },
    number: { family: 'Tomorrow', weight: 800, capHeight: .737, height: 119, digitWidth: 72, outline: 6 },
  },
  NC: {
    name: { ...dohyeon, size: 36, width: 1, tracking: 9 },
    number: { family: 'Oxanium', weight: 800, capHeight: .69, height: 108, digitWidth: 80, outline: 5 },
  },
  HT: {
    name: { ...block, size: 37, width: .95, tracking: 8.5 },
    number: { family: 'Chakra Petch', weight: 700, capHeight: .7, height: 119, digitWidth: 78, outline: 8 },
  },
  LT: {
    name: { ...gothic, size: 34, width: .94, tracking: 8 },
    number: { family: 'Giants Inline', weight: 400, capHeight: .814, height: 113, digitWidth: 80, outline: 0 },
  },
  SS: {
    name: { ...dohyeon, size: 38, width: .97, tracking: 10 },
    number: { family: 'Tektur', weight: 800, capHeight: .7, height: 111, digitWidth: 80, outline: 4.5 },
  },
  HH: {
    name: { ...gothic, size: 34, width: 1.04, tracking: 9 },
    number: { family: 'Roboto Condensed', weight: 900, capHeight: .721, height: 114, digitWidth: 76, outline: 5.5 },
  },
  WO: {
    name: { ...block, size: 36, width: .9, tracking: 8.5 },
    number: { family: 'Kdam Thmor Pro', weight: 400, capHeight: .802, height: 108, digitWidth: 73, outline: 0 },
  },
};

const chestWidth = 190;
const numberCenter = 242;

function nameUnits(name: string) {
  let advance = 0;
  let characters = 0;
  for (const char of name.normalize('NFC')) {
    if (/\p{Mark}/u.test(char)) continue;
    characters++;
    if (/\s/u.test(char)) advance += .33;
    else if (/[ilI1.'-]/.test(char)) advance += .35;
    else if (/[WMwm]/.test(char)) advance += .88;
    else if (/[\p{Script=Latin}\p{Number}]/u.test(char)) advance += .63;
    else advance += 1;
  }
  return { advance, gaps: Math.max(0, characters - 1) };
}

export function layoutJerseyMarking(team: string, name: string, number: string) {
  const face = markings[team] ?? markings.OB;
  const { advance, gaps } = nameUnits(name);
  const glyphWidth = advance * face.name.width;
  const fullSizeWidth = glyphWidth * face.name.size;
  const nameTracking = Math.min(face.name.tracking, Math.max(0, chestWidth - fullSizeWidth) / Math.max(1, gaps));
  const nameSize = Math.max(19, Math.min(face.name.size, chestWidth / Math.max(1, glyphWidth)));
  const nameWidth = Math.min(chestWidth, glyphWidth * nameSize + gaps * nameTracking);

  const digits = Math.max(1, number.length);
  const numberTracking = digits > 2 ? .35 : 2.6;
  const numberWidthLimit = face.number.slant ? chestWidth - 10 : chestWidth;
  const numberWidth = Math.min(numberWidthLimit, digits * face.number.digitWidth + (digits - 1) * numberTracking);
  const numberHeight = face.number.height;

  return {
    name: {
      style: { fontFamily: face.name.family, fontWeight: face.name.weight, letterSpacing: nameTracking },
      fontSize: nameSize,
      textLength: Math.max(1, nameWidth),
    },
    number: {
      style: {
        fontFamily: `"${face.number.family}", "Teko", sans-serif`,
        fontWeight: face.number.weight,
        fontVariantNumeric: 'tabular-nums',
        letterSpacing: numberTracking,
      },
      fontSize: numberHeight / face.number.capHeight,
      textLength: numberWidth,
      baseline: numberCenter + numberHeight / 2,
      outline: face.number.outline * (digits > 2 ? .84 : 1),
      transform: face.number.slant
        ? `translate(0 ${numberCenter}) skewX(${face.number.slant}) translate(0 ${-numberCenter})`
        : undefined,
    },
  };
}
