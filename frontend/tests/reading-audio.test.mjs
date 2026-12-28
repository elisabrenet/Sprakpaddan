import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import recordings from '../src/data/readingQuestionAudio.json' with { type: 'json' }

test('alla läsfrågor i båda demonivåerna har en befintlig ljudfil', async () => {
    const demo = JSON.parse(await readFile(new URL('../public/demo.json', import.meta.url), 'utf8'))
    const questions = new Set()
    for (const route of ['/api/reading-exercises', '/api/reading-exercises?level=2']) {
        for (const story of demo.routes[route]) {
            for (const variant of [story, ...(story.additionalQuestions ?? [])]) questions.add(variant.question)
        }
    }
    for (const question of questions) {
        const path = recordings[question]
        assert.ok(path, question)
        assert.ok((await readFile(new URL('../public' + path, import.meta.url))).length > 0, path)
    }
})
