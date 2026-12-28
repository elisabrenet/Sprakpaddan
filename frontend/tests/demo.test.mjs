import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('demofacit använder samma format och har ett rätt svar per frågevariant', async () => {
    const demo = JSON.parse(await readFile(new URL('../public/demo.json', import.meta.url), 'utf8'))
    for (const route of ['/api/reading-exercises', '/api/reading-exercises?level=2', '/api/wordgame-exercises']) {
        for (const exercise of demo.routes[route]) {
            const correctIds = demo.answers[exercise.id]
            const questions = [exercise, ...(exercise.additionalQuestions ?? [])]
            assert.ok(Array.isArray(correctIds), String(exercise.id))
            assert.equal(correctIds.length, questions.length)
            assert.equal(new Set(correctIds).size, correctIds.length)
            for (const question of questions) {
                assert.equal(question.choices.filter((choice) => correctIds.includes(choice.id)).length, 1)
            }
        }
    }
})
