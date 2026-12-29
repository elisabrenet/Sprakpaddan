import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import recordings from '../src/data/wordAudio.json' with { type: 'json' }
import { findWordAudio, sentenceWordList, matchesSentenceOrder } from '../src/utils/sentenceWords.ts'

test('ordkort bevarar svenska ord, i dag och sammansatta ord utan skiljetecken', () => {
    assert.deepEqual(sentenceWordList('Vi går i dag, till en blå-grön båt!'), ['Vi', 'går', 'i dag', 'till', 'en', 'blå-grön', 'båt'])
    assert.deepEqual(sentenceWordList(''), [])
})

test('lika ord får byta plats, men inget ordkort får användas två gånger', () => {
    const words = sentenceWordList('En hund och en katt.')
    assert.equal(matchesSentenceOrder(words, [3, 1, 2, 0, 4]), true)
    assert.equal(matchesSentenceOrder(words, [0, 1, 2, 0, 4]), false)
    assert.equal(matchesSentenceOrder(words, [0, 1, 2, 3]), false)
    assert.equal(matchesSentenceOrder(words, [0, 4, 2, 3, 1]), false)
    assert.equal(matchesSentenceOrder(words, [0, 1, 2, 3, 99]), false)
})

test('alla nuvarande demomeningar har ordljud och meningsljud att återanvända', async () => {
    const { routes } = JSON.parse(await readFile(new URL('../public/demo.json', import.meta.url), 'utf8'))
    const exercises = routes['/api/exercises']
    assert.ok(exercises.length >= 5)
    for (const exercise of exercises) {
        const words = sentenceWordList(exercise.text)
        assert.ok(words.length > 1)
        assert.ok((await readFile(new URL('../public' + exercise.audio, import.meta.url))).length > 0)
        for (const word of words) assert.ok(findWordAudio(word, recordings), word)
        assert.equal(matchesSentenceOrder(words, words.map((_, index) => index)), true)
    }
})
