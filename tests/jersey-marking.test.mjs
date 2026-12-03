import assert from 'node:assert/strict';
import test from 'node:test';
import { layoutJerseyMarking } from '../app/jersey-marking.ts';

test('three-digit jersey numbers retain their height and narrow to fit', () => {
  for (const team of ['LG', 'OB', 'KT', 'SK', 'NC', 'HT', 'LT', 'SS', 'HH', 'WO']) {
    const two = layoutJerseyMarking(team, '', '88').number;
    const three = layoutJerseyMarking(team, '', '888').number;
    assert.equal(three.fontSize, two.fontSize, team);
    assert.equal(three.baseline, two.baseline, team);
    assert.ok(three.style.letterSpacing < two.style.letterSpacing, team);
    assert.ok(three.textLength <= 190 && three.textLength / 3 < two.textLength / 2, team);
  }
});

test('names spend their letter spacing before reducing font size', () => {
  const short = layoutJerseyMarking('LG', '김야구', '23').name;
  const medium = layoutJerseyMarking('LG', '가나다라마바', '23').name;
  const long = layoutJerseyMarking('LG', '가나다라마바사아', '23').name;
  assert.equal(medium.fontSize, short.fontSize);
  assert.ok(medium.style.letterSpacing > 0 && medium.style.letterSpacing < short.style.letterSpacing);
  assert.equal(long.style.letterSpacing, 0);
  assert.ok(long.fontSize < short.fontSize);
  assert.ok(medium.textLength <= 190 && long.textLength <= 190);
});
