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

test('rätt svar kan hamna på alla tre platser och alla sex ordningar är möjliga', () => {
    const choices = Object.freeze([{ id: 8, text: 'Räv' }, { id: 9, text: 'Ring' }, { id: 10, text: 'Säng' }])
    const orders = new Set()
    const correctPositions = new Set()
    for (const first of [0, 0.5, 0.999]) {
        for (const second of [0, 0.999]) {
            const values = [first, second]
            const result = shuffle(choices, () => values.shift())
            orders.add(result.map((choice) => choice.id).join(','))
            correctPositions.add(result.findIndex((choice) => choice.id === 8))
            assert.ok(result.every((choice) => choices.includes(choice)))
        }
    }
    assert.equal(orders.size, 6)
    assert.deepEqual([...correctPositions].sort(), [0, 1, 2])
})
