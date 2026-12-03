import test from 'node:test';
import assert from 'node:assert/strict';
import {toKorean} from '../lib/korean-input.js';

test('English keyboard input composes Korean names and the no-player answer',()=>{
 for(const [keys,name] of [['rlaehdud','김도영'],['chl ehddnjs','최 동원'],['djqtdma','없음'],['dhwlghks','오지환'],['rhkrrhksdn','곽관우']]) assert.equal(toKorean(keys),name);
});
test('Incremental entry matches paste, including compound vowels and final consonants',()=>{
 for(const keys of ['rlaehdud','chlehddnjs','djqtdma','rkqtdl','dkssudgktpdy','Rk','dml']) {
  let value='';for(const key of keys)value=toKorean(value+key);
  assert.equal(value,toKorean(keys),keys);
 }
 assert.equal(toKorean('rkqtdl'),'값이');
});
test('Native Korean, numbers, punctuation, and empty values remain intact',()=>{
 for(const value of ['김도영','없음','최동원 11','', 'ㄱ', '과', '값'])assert.equal(toKorean(value),value);
 assert.equal(toKorean('김e'),'김ㄷ');
 assert.equal(toKorean('김도dud'),'김도영');
});
