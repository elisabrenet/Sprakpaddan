import { grantForSession } from './test-support/panel-fixture.js'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readFile, stat } from 'node:fs/promises'
import test from 'node:test'
import express from 'express'
import pg from 'pg'
import { createAuthRouter } from './auth.js'
import { createChildrenRouter } from './children.js'
import { createChoiceRouter } from './choice-exercises.js'

test('lästräning genom API och PostgreSQL', async (t) => {
    const schema = `reading_test_${randomBytes(8).toString('hex')}`
    const admin = new pg.Pool()
    const pool = new pg.Pool({ options: `-c search_path=${schema}` })
    let server
    let created = false
    try {
        await admin.query(`CREATE SCHEMA "${schema}"`)
        created = true
        for (const file of ['schema.sql', 'accounts.sql', 'children.sql', 'progress.sql', 'training.sql', 'reading.sql', 'wordgame.sql', 'seed.sql', 'seed-reading.sql', 'reading.sql', 'seed-reading.sql']) {
            await pool.query(await readFile(new URL(`./db/${file}`, import.meta.url), 'utf8'))
        }
        const app = express()
        app.use(express.json({ limit: '8kb' }))
        app.use('/api/auth', createAuthRouter(pool))
        app.use('/api/children', createChildrenRouter(pool))
        app.use('/api/reading-exercises', createChoiceRouter(pool, 'reading'))
        server = app.listen(0, '127.0.0.1')
        await once(server, 'listening')
        const base = `http://127.0.0.1:${server.address().port}/api`
        const password = `Test-${randomBytes(16).toString('hex')}`
        async function request(path, { method = 'GET', body, cookie, origin = 'http://localhost:5173' } = {}) {
            const panelToken = await grantForSession(pool, cookie)
            return fetch(base + path, {
                method, headers: {
                    Origin: origin,
                    ...(panelToken ? { 'X-Parent-Unlock': panelToken } : {}),
                    ...(body ? { 'Content-Type': 'application/json' } : {}),
                    ...(cookie ? { Cookie: cookie } : {}),
                },
                ...(body ? { body: JSON.stringify(body) } : {}),
            })
        }
        const questions = await (await request('/reading-exercises')).json()
        const question = questions.find((item) => item.text === 'Vi såg en räv.')
        const right = question.choices.find((choice) => choice.text === 'Räv')
        const wrong = question.choices.find((choice) => choice.text === 'Hare')
        const runId = randomUUID()
        let cookie
        let childId

        await t.test('nio frågor och tre alternativ visas utan facit', async () => {
            assert.equal(questions.length, 9)
            for (const question of questions) {
                assert.equal(question.choices.length, 3)
                assert.ok(question.audio)
                assert.deepEqual(Object.keys(question.choices[0]).sort(), ['id', 'text'])
            }
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM reading_questions')).rows[0].n, 9)
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM reading_choices')).rows[0].n, 27)
        })

        await t.test('gäster kan svara men får ingen sparad historik', async () => {
            const wrongResult = await request(`/reading-exercises/${question.id}/answers`, {
                method: 'POST', body: { choiceId: wrong.id, correct: true },
            })
            assert.deepEqual(await wrongResult.json(), { correct: false, saved: false, choiceId: wrong.id })
            const rightResult = await request(`/reading-exercises/${question.id}/answers`, {
                method: 'POST', body: { choiceId: right.id },
            })
            assert.deepEqual(await rightResult.json(), { correct: true, saved: false, choiceId: right.id })
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM reading_answers')).rows[0].n, 0)
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM exercise_completions')).rows[0].n, 0)
        })

        await t.test('ogiltiga och främmande svarsalternativ avvisas', async () => {
            const otherChoice = questions.find((item) => item.id !== question.id).choices[0]
            for (const choiceId of [0, String(right.id), otherChoice.id]) {
                assert.equal((await request(`/reading-exercises/${question.id}/answers`, {
                    method: 'POST', body: { choiceId },
                })).status, 400)
            }
            assert.equal((await request(`/reading-exercises/${question.id}/answers`, {
                method: 'POST', body: { choiceId: right.id }, origin: 'https://example.invalid',
            })).status, 403)
        })

        await t.test('profilens ljudurval används även för lästräning', async () => {
            const registration = await request('/auth/register', {
                method: 'POST', body: { email: 'reading-parent@example.test', password },
            })
            assert.equal(registration.status, 201)
            cookie = registration.headers.get('set-cookie').split(';')[0]
            const child = await request('/children', { method: 'POST', cookie, body: { nickname: 'Läsaren', avatar: 'owl' } })
            childId = (await child.json()).profile.id
            const save = await request(`/children/${childId}/training`, {
                method: 'PUT', cookie, body: { allCategories: false, categoryCodes: ['r'] },
            })
            assert.equal(save.status, 200)
            const list = await request(`/children/${childId}/reading-exercises`, { cookie })
            assert.deepEqual((await list.json()).map((item) => item.id), [question.id])
        })

        await t.test('fel svar sparas som försök, omskick räknas inte dubbelt', async () => {
            const path = `/children/${childId}/reading-exercises/${question.id}/answers`
            const body = { choiceId: wrong.id, runId, requestId: randomUUID(), attempts: 99, correct: true }
            const first = await request(path, { method: 'POST', cookie, body })
            assert.deepEqual(await first.json(), { correct: false, saved: false, attempts: 1, choiceId: wrong.id })
            const retry = await request(path, { method: 'POST', cookie, body })
            assert.deepEqual(await retry.json(), { correct: false, saved: false, attempts: 1, choiceId: wrong.id })
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM reading_answers')).rows[0].n, 1)
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM exercise_completions')).rows[0].n, 0)
        })

        await t.test('rätt svar slutför läsningen och räknar tidigare försök', async () => {
            const path = `/children/${childId}/reading-exercises/${question.id}/answers`
            const body = { choiceId: right.id, runId, requestId: randomUUID() }
            const first = await request(path, { method: 'POST', cookie, body })
            assert.deepEqual(await first.json(), { correct: true, saved: true, attempts: 2, choiceId: right.id })
            const repeated = await request(path, { method: 'POST', cookie, body })
            assert.deepEqual(await repeated.json(), { correct: true, saved: true, attempts: 2, choiceId: right.id })
            const late = await request(path, {
                method: 'POST', cookie, body: { choiceId: wrong.id, runId, requestId: randomUUID() },
            })
            assert.deepEqual(await late.json(), { correct: true, saved: true, attempts: 2, choiceId: right.id })
            const history = await (await request(`/children/${childId}/completions`, { cookie })).json()
            assert.equal(history.total, 1)
            assert.equal(history.recent[0].exerciseType, 'reading')
            assert.equal(history.recent[0].readingAttempts, 2)
        })

        await t.test('ett nytt lästillfälle kan sparas och samtidiga omskick ger en registrering', async () => {
            const body = { choiceId: right.id, runId: randomUUID(), requestId: randomUUID() }
            const path = `/children/${childId}/reading-exercises/${question.id}/answers`
            const results = await Promise.all([request(path, { method: 'POST', cookie, body }), request(path, { method: 'POST', cookie, body })])
            for (const result of results) {
                assert.deepEqual(await result.json(), { correct: true, saved: true, attempts: 1, choiceId: right.id })
            }
            const history = await (await request(`/children/${childId}/completions`, { cookie })).json()
            assert.equal(history.total, 2)
            assert.equal(history.uniqueExercises, 1)
            assert.equal(history.recent[0].readingAttempts, 1)
        })

        await t.test('läspoäng kan inte sparas genom uttalets självrapportering', async () => {
            const response = await request(`/children/${childId}/completions`, {
                method: 'POST', cookie, body: { exerciseId: question.id, requestId: randomUUID() },
            })
            assert.equal(response.status, 400)
        })

        await t.test('förälderns två läsnivåer sparas och filtrerar innehåll med ljudurvalet', async () => {
            const seed = await readFile(new URL('./db/seed-reading-level2.sql', import.meta.url), 'utf8')
            await pool.query(seed)
            await pool.query(seed)
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM reading_questions')).rows[0].n, 12)
            const path = `/children/${childId}/reading-settings`
            assert.deepEqual(await (await request(path, { cookie })).json(), { difficulty: 1 })
            for (const difficulty of [0, 3, '2', null]) {
                assert.equal((await request(path, { method: 'PUT', cookie, body: { difficulty } })).status, 400)
            }
            assert.equal((await request(path, { method: 'PUT', cookie, body: { difficulty: 2 } })).status, 200)
            assert.deepEqual(await (await request(path, { cookie })).json(), { difficulty: 2 })
            await request(`/children/${childId}/training`, {
                method: 'PUT', cookie, body: { allCategories: true, categoryCodes: [] },
            })
            const level2 = await (await request(`/children/${childId}/reading-exercises`, { cookie })).json()
            assert.equal(level2.length, 3)
            assert.ok(level2.every((exercise) => exercise.difficulty === 2 && exercise.choices.length === 3))
            const audioFiles = { 'Ett barn': 'raven', Maja: 'ringen', Sara: 'kjolen' }
            for (const [start, file] of Object.entries(audioFiles)) {
                const exercise = level2.find((item) => item.text.startsWith(start))
                assert.equal(exercise.audio, `/audio/lasning-niva2-${file}.mp3`)
                assert.ok((await readFile(new URL(`../frontend/public${exercise.audio}`, import.meta.url))).length > 0)
            }
            const item = level2.find((exercise) => exercise.text.startsWith('Maja'))
            const correct = item.choices.find((choice) => choice.text === 'På bordet')
            const result = await request(`/children/${childId}/reading-exercises/${item.id}/answers`, {
                method: 'POST', cookie, body: { choiceId: correct.id, runId: randomUUID(), requestId: randomUUID() },
            })
            assert.equal((await result.json()).saved, true)
            await request(`/children/${childId}/training`, {
                method: 'PUT', cookie, body: { allCategories: false, categoryCodes: ['rl'] },
            })
            assert.deepEqual((await (await request(`/children/${childId}/reading-exercises`, { cookie })).json()).map((exercise) => exercise.id), [item.id])
            assert.equal((await (await request('/reading-exercises')).json()).length, 9)
            await request(path, { method: 'PUT', cookie, body: { difficulty: 1 } })
            const restored = await (await request(`/children/${childId}/reading-exercises`, { cookie })).json()
            assert.ok(restored.every((exercise) => exercise.difficulty === 1))
            assert.equal(restored.length, 1)
            assert.equal((await (await request(`/children/${childId}/completions`, { cookie })).json()).total, 3)
        })

        await t.test('andra vuxna och oinloggade kommer inte åt profilens läsresultat', async () => {
            const response = await request('/auth/register', {
                method: 'POST', body: { email: 'other-reading@example.test', password },
            })
            const otherCookie = response.headers.get('set-cookie').split(';')[0]
            const path = `/children/${childId}/reading-exercises`
            assert.equal((await request(path, { cookie: otherCookie })).status, 404)
            assert.equal((await request(`${path}/${question.id}/answers`, {
                method: 'POST', cookie: otherCookie, body: { choiceId: right.id, runId: randomUUID(), requestId: randomUUID() },
            })).status, 404)
            assert.equal((await request(`/children/${childId}/reading-settings`, { cookie: otherCookie })).status, 404)
            assert.equal((await request(`/children/${childId}/reading-settings`, {
                method: 'PUT', cookie: otherCookie, body: { difficulty: 2 },
            })).status, 404)
            assert.equal((await request(`/children/${childId}/reading-settings`)).status, 401)
            assert.equal((await request(path)).status, 401)
            assert.equal((await request(`/children/${childId}/completions`, { cookie: otherCookie })).status, 404)
        })
        await t.test('nio nya övningar har matchande nivåer, frågor och ljudfiler utan dubbletter', async () => {
            const seed = await readFile(new URL('./db/seed-reading-pairs.sql', import.meta.url), 'utf8')
            await pool.query(seed)
            await pool.query(seed)
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM reading_questions')).rows[0].n, 30)
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM reading_choices')).rows[0].n, 90)

            const { rows } = await pool.query(`
                SELECT e.id, e.text, e.difficulty, e.audio_path, q.question, sc.code,
                       json_agg(json_build_object('text', c.text, 'correct', c.is_correct)
                                ORDER BY c.position) AS choices
                FROM exercises e
                JOIN reading_questions q ON q.exercise_id = e.id
                JOIN reading_choices c ON c.exercise_id = e.id
                JOIN exercise_sound_categories esc ON esc.exercise_id = e.id
                JOIN sound_categories sc ON sc.id = esc.sound_category_id
                WHERE e.exercise_type = 'reading' AND e.audio_path LIKE '/audio/lasning-%-niva_.mp3'
                GROUP BY e.id, q.question, sc.code`)
            assert.equal(rows.length, 18)
            const questionAudio = JSON.parse(await readFile(new URL('../frontend/src/data/readingQuestionAudio.json', import.meta.url), 'utf8'))
            const categories = { roboten: 'r', skidorna: 'sj', middagen: 'tj', bollen: 'ng',
                ornen: 'rn', frona: 'rd', filmen: 'rt', fotbollen: 'rs', badet: 'rl' }
            for (const [slug, category] of Object.entries(categories)) {
                const levels = [1, 2].map((level) => rows.find((row) => row.audio_path === `/audio/lasning-${slug}-niva${level}.mp3`))
                assert.ok(levels.every(Boolean), slug)
                assert.deepEqual(levels.map((row) => row.difficulty), [1, 2])
                assert.ok(levels[1].text.startsWith(levels[0].text + ' '), slug)
                assert.equal(levels[0].question, levels[1].question)
                assert.deepEqual(levels[0].choices, levels[1].choices)
                assert.equal(levels[0].choices.length, 3)
                assert.equal(levels[0].choices.filter((choice) => choice.correct).length, 1)
                assert.ok(levels.every((row) => row.code === category))
                const audio = `/audio/lasning-${slug}-fraga.mp3`
                assert.equal(questionAudio[levels[0].question], audio)
                for (const path of [...levels.map((row) => row.audio_path), audio]) {
                    // Endast filnamn och storlek kontrolleras; inget ljud spelas upp.
                    assert.ok((await stat(new URL(`../frontend/public${path}`, import.meta.url))).size > 0)
                }
            }

            await request(`/children/${childId}/training`, {
                method: 'PUT', cookie, body: { allCategories: true, categoryCodes: [] },
            })
            for (const difficulty of [1, 2]) {
                await request(`/children/${childId}/reading-settings`, { method: 'PUT', cookie, body: { difficulty } })
                const exercises = await (await request(`/children/${childId}/reading-exercises`, { cookie })).json()
                assert.equal(exercises.length, difficulty === 1 ? 18 : 12)
                assert.ok(exercises.every((exercise) => exercise.difficulty === difficulty))
                assert.equal(exercises.filter((exercise) => /-niva[12]\.mp3$/.test(exercise.audio)).length, 9)
                assert.ok(exercises.every((exercise) => exercise.choices.length === 3
                    && exercise.choices.every((choice) => !Object.hasOwn(choice, 'is_correct'))))
            }
            const guest = await (await request('/reading-exercises')).json()
            assert.equal(guest.length, 18)
            assert.ok(guest.every((exercise) => exercise.difficulty === 1))
        })
        await t.test('medium har tre separata frågor per berättelse utan att befintlig historik ändras', async () => {
            const originalChoices = (await pool.query('SELECT id, exercise_id, position, text, is_correct FROM reading_choices ORDER BY id')).rows
            const historyBefore = (await pool.query('SELECT * FROM exercise_completions ORDER BY id')).rows
            const schemaSql = await readFile(new URL('./db/reading.sql', import.meta.url), 'utf8')
            const questionSeed = await readFile(new URL('./db/seed-reading-questions.sql', import.meta.url), 'utf8')
            for (let pass = 0; pass < 2; pass++) {
                await pool.query(schemaSql)
                await pool.query(questionSeed)
            }
            assert.deepEqual((await pool.query(
                'SELECT id, exercise_id, position, text, is_correct FROM reading_choices WHERE question_number = 1 ORDER BY id'
            )).rows, originalChoices)
            assert.deepEqual((await pool.query('SELECT * FROM exercise_completions ORDER BY id')).rows, historyBefore)
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM reading_questions')).rows[0].n, 54)
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM reading_choices')).rows[0].n, 162)

            await request(`/children/${childId}/reading-settings`, { method: 'PUT', cookie, body: { difficulty: 2 } })
            const medium = await (await request(`/children/${childId}/reading-exercises`, { cookie })).json()
            assert.equal(medium.length, 12)
            for (const story of medium) {
                const variants = [story, ...story.additionalQuestions]
                assert.equal(variants.length, 3)
                assert.equal(new Set(variants.map((item) => item.question)).size, 3)
                assert.equal(new Set(variants.flatMap((item) => item.choices.map((choice) => choice.id))).size, 9)
                for (const variant of variants) {
                    assert.equal(variant.choices.length, 3)
                    for (const choice of variant.choices) {
                        assert.deepEqual(Object.keys(choice).sort(), ['id', 'text'])
                        const response = await request(`/reading-exercises/${story.id}/answers`, {
                            method: 'POST', body: { choiceId: choice.id },
                        })
                        assert.equal(response.status, 200)
                        const expected = (await pool.query('SELECT is_correct FROM reading_choices WHERE id = $1', [choice.id])).rows[0].is_correct
                        assert.equal((await response.json()).correct, expected)
                    }
                }
            }
            const easy = await (await request('/reading-exercises')).json()
            assert.equal(easy.length, 18)
            assert.ok(easy.every((story) => story.additionalQuestions === undefined))
        })

    } finally {
        if (server) await new Promise((resolve) => server.close(resolve))
        await pool.end()
        if (created) await admin.query(`DROP SCHEMA "${schema}" CASCADE`)
        await admin.end()
    }
})
