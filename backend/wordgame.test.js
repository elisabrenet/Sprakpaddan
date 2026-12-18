import { grantForSession } from './test-support/panel-fixture.js'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import express from 'express'
import pg from 'pg'
import { createAuthRouter } from './auth.js'
import { createChildrenRouter } from './children.js'
import { createChoiceRouter } from './choice-exercises.js'

test('ordspel genom API och PostgreSQL', async (t) => {
    const schema = `wordgame_test_${randomBytes(8).toString('hex')}`
    const admin = new pg.Pool()
    const pool = new pg.Pool({ options: `-c search_path=${schema}` })
    let server
    let created = false
    try {
        await admin.query(`CREATE SCHEMA "${schema}"`)
        created = true
        for (const file of ['schema.sql', 'accounts.sql', 'children.sql', 'progress.sql', 'training.sql', 'reading.sql', 'wordgame.sql', 'seed.sql', 'seed-reading.sql', 'seed-wordgame.sql', 'wordgame.sql', 'seed-wordgame.sql']) {
            await pool.query(await readFile(new URL(`./db/${file}`, import.meta.url), 'utf8'))
        }
        const app = express()
        app.use(express.json({ limit: '8kb' }))
        app.use('/api/auth', createAuthRouter(pool))
        app.use('/api/children', createChildrenRouter(pool))
        app.use('/api/wordgame-exercises', createChoiceRouter(pool, 'word_game'))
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
        const questions = await (await request('/wordgame-exercises')).json()
        const sprite = '/img/ordspel1.png'
        const words = ["Kyckling","Stjärna","Säng","Räv","Ring","Hjärta","Cykel","Björn","Böcker","Skog","Katt","Mus","Bord","Hare","Kjol","Kruka","Tårta"]
        const question = questions.find((item) => item.image === sprite + '#4')
        const right = question.choices.find((choice) => choice.text === 'Räv')
        const wrong = question.choices.find((choice) => choice.text === 'Katt')
        const runId = randomUUID()
        let cookie
        let childId

        await t.test('17 bildfrågor och tre alternativ visas utan facit', async () => {
            assert.equal(questions.length, words.length)
            for (const question of questions) {
                assert.equal(question.choices.length, 3)
                assert.ok(question.image.startsWith(sprite + '#'))
                assert.equal(question.text, undefined)
                assert.deepEqual(Object.keys(question.choices[0]).sort(), ['id', 'text'])
            }
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM wordgame_questions')).rows[0].n, words.length)
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM wordgame_choices')).rows[0].n, 3 * words.length)
        })

        await t.test('alla 17 bildutsnitt har rätt svenskt ord och svarskontroll', async () => {
            const image = await readFile(new URL('../frontend/public' + sprite, import.meta.url))
            assert.equal(image.readUInt32BE(16), 1344)
            assert.equal(image.readUInt32BE(20), 756)
            for (const [index, word] of words.entries()) {
                const item = questions.find((question) => question.image === sprite + '#' + (index + 1))
                assert.ok(item)
                for (const choice of item.choices) {
                    const response = await request(`/wordgame-exercises/${item.id}/answers`, {
                        method: 'POST', body: { choiceId: choice.id },
                    })
                    assert.equal(response.status, 200)
                    assert.equal((await response.json()).correct, choice.text === word)
                }
            }
        })

        await t.test('gäster kan svara men får ingen sparad historik', async () => {
            const wrongResult = await request(`/wordgame-exercises/${question.id}/answers`, {
                method: 'POST', body: { choiceId: wrong.id, correct: true },
            })
            assert.deepEqual(await wrongResult.json(), { correct: false, saved: false, choiceId: wrong.id })
            const rightResult = await request(`/wordgame-exercises/${question.id}/answers`, {
                method: 'POST', body: { choiceId: right.id },
            })
            assert.deepEqual(await rightResult.json(), { correct: true, saved: false, choiceId: right.id })
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM wordgame_answers')).rows[0].n, 0)
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM exercise_completions')).rows[0].n, 0)
        })

        await t.test('ogiltiga och främmande svarsalternativ avvisas', async () => {
            const otherChoice = questions.find((item) => item.id !== question.id).choices[0]
            for (const choiceId of [0, String(right.id), otherChoice.id]) {
                assert.equal((await request(`/wordgame-exercises/${question.id}/answers`, {
                    method: 'POST', body: { choiceId },
                })).status, 400)
            }
            assert.equal((await request(`/wordgame-exercises/${question.id}/answers`, {
                method: 'POST', body: { choiceId: right.id }, origin: 'https://example.invalid',
            })).status, 403)
        })

        await t.test('profilens ljudurval används även för ordspel', async () => {
            const registration = await request('/auth/register', {
                method: 'POST', body: { email: 'wordgame-parent@example.test', password },
            })
            assert.equal(registration.status, 201)
            cookie = registration.headers.get('set-cookie').split(';')[0]
            const child = await request('/children', { method: 'POST', cookie, body: { nickname: 'Bildläsaren', avatar: 'owl' } })
            childId = (await child.json()).profile.id
            const save = await request(`/children/${childId}/training`, {
                method: 'PUT', cookie, body: { allCategories: false, categoryCodes: ['r'] },
            })
            assert.equal(save.status, 200)
            const list = await request(`/children/${childId}/wordgame-exercises`, { cookie })
            assert.deepEqual((await list.json()).map((item) => item.image).sort(), [sprite + '#4', sprite + '#5', sprite + '#9', sprite + '#14', sprite + '#16'].sort())
        })

        await t.test('fel svar sparas som försök, omskick räknas inte dubbelt', async () => {
            const path = `/children/${childId}/wordgame-exercises/${question.id}/answers`
            const body = { choiceId: wrong.id, runId, requestId: randomUUID(), attempts: 99, correct: true }
            const first = await request(path, { method: 'POST', cookie, body })
            assert.deepEqual(await first.json(), { correct: false, saved: false, attempts: 1, choiceId: wrong.id })
            const retry = await request(path, { method: 'POST', cookie, body })
            assert.deepEqual(await retry.json(), { correct: false, saved: false, attempts: 1, choiceId: wrong.id })
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM wordgame_answers')).rows[0].n, 1)
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM exercise_completions')).rows[0].n, 0)
        })

        await t.test('rätt svar slutför ordspelet och räknar tidigare försök', async () => {
            const path = `/children/${childId}/wordgame-exercises/${question.id}/answers`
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
            assert.equal(history.recent[0].exerciseType, 'word_game')
            assert.equal(history.recent[0].wordgameAttempts, 2)
        })

        await t.test('ett nytt speltillfälle kan sparas och samtidiga omskick ger en registrering', async () => {
            const body = { choiceId: right.id, runId: randomUUID(), requestId: randomUUID() }
            const path = `/children/${childId}/wordgame-exercises/${question.id}/answers`
            const results = await Promise.all([request(path, { method: 'POST', cookie, body }), request(path, { method: 'POST', cookie, body })])
            for (const result of results) {
                assert.deepEqual(await result.json(), { correct: true, saved: true, attempts: 1, choiceId: right.id })
            }
            const history = await (await request(`/children/${childId}/completions`, { cookie })).json()
            assert.equal(history.total, 2)
            assert.equal(history.uniqueExercises, 1)
            assert.equal(history.recent[0].wordgameAttempts, 1)
        })

        await t.test('spelresultat kan inte sparas genom uttalets självrapportering', async () => {
            const response = await request(`/children/${childId}/completions`, {
                method: 'POST', cookie, body: { exerciseId: question.id, requestId: randomUUID() },
            })
            assert.equal(response.status, 400)
        })

        await t.test('andra vuxna och oinloggade kommer inte åt profilens spelresultat', async () => {
            const response = await request('/auth/register', {
                method: 'POST', body: { email: 'other-wordgame@example.test', password },
            })
            const otherCookie = response.headers.get('set-cookie').split(';')[0]
            const path = `/children/${childId}/wordgame-exercises`
            assert.equal((await request(path, { cookie: otherCookie })).status, 404)
            assert.equal((await request(`${path}/${question.id}/answers`, {
                method: 'POST', cookie: otherCookie, body: { choiceId: right.id, runId: randomUUID(), requestId: randomUUID() },
            })).status, 404)
            assert.equal((await request(path)).status, 401)
            assert.equal((await request(`/children/${childId}/completions`, { cookie: otherCookie })).status, 404)
        })
        await t.test('återanvända nycklar avvisas och ett ljud utan bildord ger tom lista', async () => {
            const path = `/children/${childId}/wordgame-exercises/${question.id}/answers`
            const body = { choiceId: wrong.id, runId: randomUUID(), requestId: randomUUID() }
            assert.equal((await request(path, { method: 'POST', cookie, body })).status, 200)
            assert.equal((await request(path, { method: 'POST', cookie, body: { ...body, choiceId: right.id } })).status, 409)
            assert.equal((await request(path, { method: 'POST', cookie, body: { choiceId: right.id } })).status, 400)
            await request(`/children/${childId}/training`, {
                method: 'PUT', cookie, body: { allCategories: false, categoryCodes: ['rl'] },
            })
            assert.deepEqual(await (await request(`/children/${childId}/wordgame-exercises`, { cookie })).json(), [])
            assert.equal((await (await request('/wordgame-exercises')).json()).length, words.length)
        })
    } finally {
        if (server) await new Promise((resolve) => server.close(resolve))
        await pool.end()
        if (created) await admin.query(`DROP SCHEMA "${schema}" CASCADE`)
        await admin.end()
    }
})
