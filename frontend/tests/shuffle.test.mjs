import assert from 'node:assert/strict'
import test from 'node:test'
import { shuffle } from '../src/utils/shuffle.ts'

test('en omgång behåller alla unika övningar utan att ändra ursprungslistan', () => {
    const original = Object.freeze(Array.from({ length: 40 }, (_, id) => ({ id })))
    const result = shuffle(original, () => 0)
    assert.equal(new Set(result.map((item) => item.id)).size, 40)
    assert.deepEqual(result.map((item) => item.id).sort((a, b) => a - b), original.map((item) => item.id))
    assert.notDeepEqual(result, original)
    assert.equal(original[0].id, 0)
    assert.equal(new Set(result.slice(0, 5)).size, 5)
})

test('svarstexter behåller rätt id när alternativen byter plats', () => {
    const choices = [{ id: 8, text: 'Räv' }, { id: 9, text: 'Ring' }, { id: 10, text: 'Säng' }]
    const result = shuffle(choices, () => 0)
    assert.deepEqual(result, [choices[1], choices[2], choices[0]])
    assert.equal(result.find((choice) => choice.id === 8).text, 'Räv')
    assert.deepEqual(shuffle([]), [])
    assert.deepEqual(shuffle([choices[0]]), [choices[0]])
})
