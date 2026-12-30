import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import express from 'express'
import pg from 'pg'
import { createAuthRouter } from './auth.js'
import { createChildrenRouter } from './children.js'
import { grantForSession } from './test-support/panel-fixture.js'
import { sentenceWordList } from '../shared/sentenceWords.js'

test('damm, belöningar och placeringar via HTTP och PostgreSQL', async (t) => {
    const schema = 'pond_test_' + randomBytes(8).toString('hex')
    const admin = new pg.Pool()
    const pool = new pg.Pool({ options: '-c search_path=' + schema })
    let server
    let created = false
    const makeApp = () => {
        const app = express()
        app.use(express.json({ limit: '8kb' }))
        app.use('/api/auth', createAuthRouter(pool))
        app.use('/api/children', createChildrenRouter(pool))
        return app
    }
    try {
        await admin.query('CREATE SCHEMA "' + schema + '"')
        created = true
        for (const file of ['schema.sql', 'accounts.sql', 'children.sql', 'training.sql', 'pond.sql', 'pond.sql']) {
            await pool.query(await readFile(new URL('./db/' + file, import.meta.url), 'utf8'))
        }
        for (const text of ['En hund och en katt.', 'Vi går i dag.', 'Musen sitter i buren.', 'Barnet leker ute.', 'En grön groda hoppar.', 'Solen lyser i skogen.']) {
            await pool.query(`INSERT INTO exercises (text, exercise_type, difficulty, audio_path) VALUES ($1, 'pronunciation', 1, '/audio/test.mp3')`, [text])
        }
        server = makeApp().listen(0, '127.0.0.1')
        await once(server, 'listening')
        const base = 'http://127.0.0.1:' + server.address().port + '/api'
        async function request(path, { method = 'GET', body, cookie, origin = 'http://localhost:5173', grant } = {}) {
            return fetch(base + path, { method, headers: {
                Origin: origin,
                ...(cookie ? { Cookie: cookie } : {}),
                ...(grant ? { 'X-Parent-Unlock': grant } : {}),
                ...(body ? { 'Content-Type': 'application/json' } : {}),
            }, ...(body ? { body: JSON.stringify(body) } : {}) })
        }
        async function account(email) {
            const response = await request('/auth/register', {
                method: 'POST', body: { email, password: 'pond-test-password-123' },
            })
            assert.equal(response.status, 201)
            return response.headers.get('set-cookie').split(';')[0]
        }
        async function profile(cookie, nickname) {
            const grant = await grantForSession(pool, cookie)
            const response = await request('/children', {
                method: 'POST', cookie, grant, body: { nickname, avatar: 'frog' },
            })
            assert.equal(response.status, 201)
            return (await response.json()).profile.id
        }
        const owner = await account('pond-owner@example.test')
        const other = await account('pond-other@example.test')
        const child = await profile(owner, 'Första dammen')
        const sibling = await profile(owner, 'Andra dammen')
        const path = '/children/' + child + '/pond'
        let runId = randomUUID()
        const empty = Array(15).fill(null)

        async function startRound(profileId = child) {
            const response = await request(`/children/${profileId}/pond/rounds`, { method: 'POST', cookie: owner })
            assert.equal(response.status, 201)
            const round = await response.json()
            assert.equal(round.exercises.length, 5)
            assert.equal(new Set(round.exercises.map((exercise) => exercise.id)).size, 5)
            return round
        }
        function answer(round, exercise, selected = sentenceWordList(exercise.text).map((_, index) => index), profileId = child) {
            return request(`/children/${profileId}/pond/rounds/${round.runId}/answers`, {
                method: 'POST', cookie: owner, body: { exerciseId: exercise.id, selected },
            })
        }
        async function completeRound(profileId = child) {
            const round = await startRound(profileId)
            for (const [index, exercise] of round.exercises.entries()) {
                const response = await answer(round, exercise, undefined, profileId)
                assert.equal(response.status, 200)
                assert.deepEqual(await response.json(), { correct: true, completed: index === round.exercises.length - 1 })
            }
            return round.runId
        }

        await t.test('konto, ägarskap och appens ursprung krävs', async () => {
            assert.equal((await request(path)).status, 401)
            assert.equal((await request(path, { cookie: other })).status, 404)
            assert.equal((await request(path + '/rewards', { method: 'POST', cookie: other, body: { runId } })).status, 404)
            assert.equal((await request(path + '/rewards', { method: 'POST', cookie: owner, origin: 'https://other.invalid', body: { runId } })).status, 403)
        })
        await t.test('ny profil har en tom damm och ingen upplåst föräldrapanel behövs', async () => {
            const response = await request(path, { cookie: owner })
            assert.equal(response.headers.get('cache-control'), 'no-store')
            assert.deepEqual(await response.json(), { rewards: [], layout: empty })
        })
        await t.test('okända och ofärdiga omgångar kan inte ge belöning', async () => {
            const claim = (id, profileId = child) => request(`/children/${profileId}/pond/rewards`, {
                method: 'POST', cookie: owner, body: { runId: id },
            })
            assert.equal((await claim(randomUUID())).status, 409)
            const round = await startRound()
            assert.equal((await claim(round.runId)).status, 409)
            const first = round.exercises[0]
            const order = sentenceWordList(first.text).map((_, index) => index)
            assert.equal((await answer(round, round.exercises[1])).status, 409)
            assert.equal((await answer(round, { id: 2147483647, text: first.text })).status, 409)
            for (const invalid of [null, ['0'], [0.5], [-1], Array(101).fill(0)]) {
                assert.equal((await answer(round, first, invalid)).status, 400)
            }
            for (const wrong of [[], [...order].reverse(), order.map(() => 0), [...order.slice(0, -1), 999]]) {
                const response = await answer(round, first, wrong)
                assert.equal(response.status, 200)
                assert.deepEqual(await response.json(), { correct: false, completed: false })
                assert.equal((await claim(round.runId)).status, 409)
            }
            await answer(round, first)
            await answer(round, first)
            assert.equal((await claim(round.runId)).status, 409)
            assert.equal((await claim(round.runId, sibling)).status, 409)
            assert.equal((await answer(round, first, undefined, sibling)).status, 409)
            for (const exercise of round.exercises.slice(1, -1)) await answer(round, exercise)
            assert.equal((await claim(round.runId)).status, 409)
            const last = round.exercises.at(-1)
            const responses = await Promise.all(Array.from({ length: 3 }, () => answer(round, last)))
            for (const response of responses) assert.deepEqual(await response.json(), { correct: true, completed: true })
            const row = await pool.query('SELECT completed_count FROM sentence_builder_rounds WHERE child_profile_id = $1 AND run_id = $2', [child, round.runId])
            assert.equal(row.rows[0].completed_count, 5)
            // Ingen belöning har begärts för den färdiga kontrollomgången.
            assert.equal((await pool.query('SELECT 1 FROM pond_rewards WHERE child_profile_id = $1', [child])).rowCount, 0)
        })
        await t.test('omgångar och svar kräver rätt konto och appens ursprung', async () => {
            const round = await startRound()
            const body = { exerciseId: round.exercises[0].id, selected: [0, 1] }
            for (const suffix of ['/rounds', `/rounds/${round.runId}/answers`]) {
                assert.equal((await request(path + suffix, { method: 'POST', body })).status, 401)
                assert.equal((await request(path + suffix, { method: 'POST', cookie: other, body })).status, 404)
                assert.equal((await request(path + suffix, { method: 'POST', cookie: owner, origin: 'https://other.invalid', body })).status, 403)
            }
        })
        await t.test('profilens ljudval styr omgången och korta omgångar kan slutföras', async () => {
            const profileId = await profile(owner, 'Kort omgång')
            const category = await pool.query("INSERT INTO sound_categories (code, name) VALUES ('builder-test', 'Testljud') RETURNING id")
            const exercise = await pool.query("SELECT id FROM exercises WHERE text = 'En hund och en katt.'")
            await pool.query('INSERT INTO exercise_sound_categories VALUES ($1, $2)', [exercise.rows[0].id, category.rows[0].id])
            await pool.query('INSERT INTO child_training_preferences VALUES ($1, false)', [profileId])
            await pool.query('INSERT INTO child_training_categories VALUES ($1, $2)', [profileId, category.rows[0].id])
            const response = await request(`/children/${profileId}/pond/rounds`, { method: 'POST', cookie: owner })
            const round = await response.json()
            assert.equal(round.exercises.length, 1)
            assert.equal(round.exercises[0].id, exercise.rows[0].id)
            const answerResponse = await answer(round, round.exercises[0], [3, 1, 2, 0, 4], profileId)
            assert.deepEqual(await answerResponse.json(), { correct: true, completed: true })
            assert.equal((await request(`/children/${profileId}/pond/rewards`, { method: 'POST', cookie: owner, body: { runId: round.runId } })).status, 200)
            await pool.query('DELETE FROM child_training_categories WHERE child_profile_id = $1', [profileId])
            const emptyRound = await (await request(`/children/${profileId}/pond/rounds`, { method: 'POST', cookie: owner })).json()
            assert.deepEqual(emptyRound, { runId: null, exercises: [] })
        })
        await t.test('en utgången färdig omgång ger inte en ny belöning', async () => {
            const id = await completeRound()
            await pool.query(`UPDATE sentence_builder_rounds SET expires_at = now() - interval '1 minute' WHERE child_profile_id = $1 AND run_id = $2`, [child, id])
            assert.equal((await request(path + '/rewards', { method: 'POST', cookie: owner, body: { runId: id } })).status, 409)
        })
        await t.test('belöningen väljs på servern och samma omgång ger bara en sak', async () => {
            runId = await completeRound()
            assert.equal((await request(path + '/rewards', { method: 'POST', cookie: owner, body: { runId: 'fel' } })).status, 400)
            const responses = await Promise.all(Array.from({ length: 4 }, () =>
                request(path + '/rewards', { method: 'POST', cookie: owner, body: { runId, kind: 'stone' } })))
            for (const response of responses) {
                assert.equal(response.status, 200)
                assert.deepEqual(await response.json(), { kind: 'lily' })
            }
            const state = await (await request(path, { cookie: owner })).json()
            assert.equal(state.rewards.length, 1)
        })
        await t.test('nya omgångar ger olika saker och syskon har egna samlingar', async () => {
            for (const kind of ['flower', 'stone']) {
                const response = await request(path + '/rewards', { method: 'POST', cookie: owner, body: { runId: await completeRound() } })
                assert.deepEqual(await response.json(), { kind })
            }
            const siblingState = await (await request('/children/' + sibling + '/pond', { cookie: owner })).json()
            assert.deepEqual(siblingState, { rewards: [], layout: empty })
        })
        await t.test('okända saker, fel antal platser och osamlade saker avvisas', async () => {
            const bad = empty.slice()
            bad[0] = bad[1] = 'lily'
            for (const layout of [[], null, {}, [...empty.slice(0, -1), 'unknown'], empty.map((item, index) => index === 7 ? 'lily' : item), bad]) {
                assert.equal((await request(path + '/layout', { method: 'POST', cookie: owner, body: { layout } })).status, 400)
            }
        })
        const layout = empty.slice()
        layout[0] = 'lily'
        layout[1] = 'flower'
        layout[2] = 'stone'
        await t.test('placeringar sparas och en ny belöning tömmer inte dammen', async () => {
            const response = await request(path + '/layout', { method: 'POST', cookie: owner, body: { layout } })
            assert.equal(response.status, 200)
            assert.deepEqual((await response.json()).layout, layout)
            await request(path + '/rewards', { method: 'POST', cookie: owner, body: { runId: await completeRound() } })
            const state = await (await request(path, { cookie: owner })).json()
            assert.deepEqual(state.layout, layout)
            assert.equal(state.rewards.length, 4)
        })
        await t.test('en ny appinstans hämtar samma sparade damm', async () => {
            const fresh = makeApp().listen(0, '127.0.0.1')
            await once(fresh, 'listening')
            try {
                const response = await fetch('http://127.0.0.1:' + fresh.address().port + '/api' + path, { headers: { Cookie: owner } })
                assert.deepEqual((await response.json()).layout, layout)
            } finally { await new Promise((resolve) => fresh.close(resolve)) }
        })
        await t.test('ta tillbaka en sak behåller hela samlingen', async () => {
            const response = await request(path + '/layout', { method: 'POST', cookie: owner, body: { layout: empty } })
            const state = await response.json()
            assert.deepEqual(state.layout, empty)
            assert.equal(state.rewards.length, 4)
        })
        await t.test('profilborttagning tar bort bara profilens damm och belöningar', async () => {
            const grant = await grantForSession(pool, owner)
            assert.equal((await request('/children/' + child, { method: 'DELETE', cookie: owner, grant })).status, 204)
            for (const table of ['pond_rewards', 'child_ponds', 'sentence_builder_rounds']) {
                assert.equal((await pool.query('SELECT 1 FROM ' + table + ' WHERE child_profile_id = $1', [child])).rowCount, 0)
            }
            assert.equal((await request('/children/' + sibling + '/pond', { cookie: owner })).status, 200)
        })

        await t.test('gamla dammar uppgraderas utan att tappa belöningar eller placeringar', async () => {
            await pool.query(`
                ALTER TABLE child_ponds DROP CONSTRAINT child_ponds_layout_check;
                ALTER TABLE child_ponds ADD CONSTRAINT child_ponds_layout_check CHECK (jsonb_array_length(layout) = 9);
                ALTER TABLE pond_rewards DROP CONSTRAINT pond_rewards_kind_check;
                ALTER TABLE pond_rewards ADD CONSTRAINT pond_rewards_kind_check CHECK (kind IN ('lily', 'flower', 'stone'));
            `)
            const oldLayout = Array(9).fill(null)
            oldLayout[0] = 'lily'
            oldLayout[2] = 'flower'
            oldLayout[8] = 'stone'
            const oldIds = []
            for (const kind of ['lily', 'flower', 'stone', 'lily']) {
                const id = randomUUID()
                oldIds.push(id)
                await pool.query('INSERT INTO pond_rewards (child_profile_id, run_id, kind) VALUES ($1, $2, $3)', [sibling, id, kind])
            }
            await pool.query('INSERT INTO child_ponds (child_profile_id, layout) VALUES ($1, $2)', [sibling, JSON.stringify(oldLayout)])
            const upgrade = await readFile(new URL('./db/pond.sql', import.meta.url), 'utf8')
            await pool.query(upgrade)
            await pool.query(upgrade)
            const siblingPath = '/children/' + sibling + '/pond'
            const state = await (await request(siblingPath, { cookie: owner })).json()
            assert.deepEqual(state.layout, [null, null, null, ...oldLayout, null, null, null])
            assert.deepEqual(state.rewards.map((reward) => reward.id).sort(), oldIds.sort())
            for (const kind of ['reeds', 'mushroom', 'butterfly']) {
                const response = await request(siblingPath + '/rewards', {
                    method: 'POST', cookie: owner, body: { runId: await completeRound(sibling) },
                })
                assert.equal(response.status, 200)
                assert.deepEqual(await response.json(), { kind })
            }
            const layout = Array(15).fill(null)
            layout[14] = 'butterfly'
            const response = await request(siblingPath + '/layout', { method: 'POST', cookie: owner, body: { layout } })
            assert.equal(response.status, 200)
            assert.equal((await response.json()).layout[14], 'butterfly')
        })
    } finally {
        if (server) await new Promise((resolve) => server.close(resolve))
        await pool.end()
        if (created) await admin.query('DROP SCHEMA "' + schema + '" CASCADE')
        await admin.end()
    }
})
