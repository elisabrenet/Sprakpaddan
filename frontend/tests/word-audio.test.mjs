import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import recordings from '../src/data/wordAudio.json' with { type: 'json' }
import { findWordAudio, splitSentence } from '../src/utils/sentenceWords.ts'

test('meningen och skiljetecknen bevaras, även med svenska bokstäver', () => {
  for (const sentence of ['Vi såg en räv.', 'Kan du läsa detta ord?', 'RÄV, säng!  Är det så?', 'Hej\nigen!']) {
    assert.equal(splitSentence(sentence).join(''), sentence)
  }
  assert.deepEqual(splitSentence('räv.'), ['räv', '.'])
  assert.equal(findWordAudio('.', recordings), undefined)
  assert.equal(findWordAudio('RÄV', recordings), '/audio/words/r%C3%A4v.mp3')
  assert.equal(findWordAudio('sa\u0308ng', recordings), '/audio/words/s%C3%A4ng.mp3')
  assert.equal(findWordAudio('ord-som-saknas', recordings), undefined)
  assert.equal(findWordAudio('constructor', recordings), undefined)
})

test('Cykeln använder den valda inspelningen och alla kopplade filer finns', async () => {
  assert.equal(findWordAudio('Cykeln', recordings), '/audio/words/cykeln1.mp3')
  for (const path of Object.values(recordings)) {
    const file = new URL(`../public${decodeURIComponent(path)}`, import.meta.url)
    assert.ok((await readFile(file)).length > 0)
  }
})
