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

test('borttagning av barnprofiler kräver upplåst ägare och rensar kopplade uppgifter', async (t) => {
    const schema = `child_delete_test_${randomBytes(8).toString('hex')}`
    const admin = new pg.Pool()
    const pool = new pg.Pool({ options: `-c search_path=${schema}` })
    let server
    let created = false
    try {
        await admin.query(`CREATE SCHEMA "${schema}"`)
        created = true
        for (const file of ['schema.sql', 'accounts.sql', 'children.sql', 'progress.sql', 'training.sql', 'reading.sql', 'wordgame.sql']) {
            await pool.query(await readFile(new URL(`./db/${file}`, import.meta.url), 'utf8'))
        }
        const app = express()
        app.use(express.json())
        app.use('/api/auth', createAuthRouter(pool))
        app.use('/api/children', createChildrenRouter(pool))
        server = app.listen(0, '127.0.0.1')
        await once(server, 'listening')
        const base = `http://127.0.0.1:${server.address().port}/api`
        async function request(path, { method = 'GET', body, cookie, unlocked = true, origin = 'http://localhost:5173' } = {}) {
            const grant = unlocked ? await grantForSession(pool, cookie) : null
            return fetch(base + path, { method, headers: {
                Origin: origin,
                ...(cookie ? { Cookie: cookie } : {}),
                ...(grant ? { 'X-Parent-Unlock': grant } : {}),
                ...(body ? { 'Content-Type': 'application/json' } : {}),
            }, ...(body ? { body: JSON.stringify(body) } : {}) })
        }
        async function account(email) {
            const result = await request('/auth/register', {
                method: 'POST', body: { email, password: randomBytes(16).toString('hex') },
            })
            assert.equal(result.status, 201)
            return result.headers.get('set-cookie').split(';')[0]
        }
        async function profile(cookie, nickname) {
            const result = await request('/children', { method: 'POST', cookie, body: { nickname, avatar: 'frog' } })
            assert.equal(result.status, 201)
            return (await result.json()).profile.id
        }
        const owner = await account('delete-owner@example.test')
        const other = await account('delete-other@example.test')
        const deletedId = await profile(owner, 'Test att ta bort')
        const keptId = await profile(owner, 'Behåll')
        const otherId = await profile(other, 'Annan ägare')
        const path = `/children/${deletedId}`

        await t.test('inloggning, upplåst panel och rätt ursprung krävs', async () => {
            assert.equal((await request(path, { method: 'DELETE' })).status, 401)
            assert.equal((await request(path, { method: 'DELETE', cookie: owner, unlocked: false })).status, 403)
            assert.equal((await request(path, { method: 'DELETE', cookie: owner, origin: 'https://example.invalid' })).status, 403)
        })
        await t.test('en annan vuxen kan inte ta bort profilen och ogiltiga id avvisas', async () => {
            assert.equal((await request(path, { method: 'DELETE', cookie: other })).status, 404)
            for (const id of ['0', '-1', 'abc', '2147483648']) {
                assert.equal((await request(`/children/${id}`, { method: 'DELETE', cookie: owner })).status, 400)
            }
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM child_profiles')).rows[0].n, 3)
        })

        const exercises = (await pool.query(`INSERT INTO exercises (text, exercise_type, difficulty) VALUES
            ('Testuttal.', 'pronunciation', 1), ('Testläsning.', 'reading', 1), ('Testord.', 'word_game', 1)
            RETURNING id`)).rows
        const reading = exercises[1].id
        const wordgame = exercises[2].id
        await pool.query("INSERT INTO sound_categories (code, name) VALUES ('r', 'R-ljud')")
        await pool.query('INSERT INTO child_training_preferences VALUES ($1, false)', [deletedId])
        await pool.query('INSERT INTO child_training_categories SELECT $1, id FROM sound_categories', [deletedId])
        await pool.query('INSERT INTO child_reading_preferences VALUES ($1, 2)', [deletedId])
        for (const [table, id] of [['reading', reading], ['wordgame', wordgame]]) {
            await pool.query(`INSERT INTO ${table}_questions VALUES ($1, 'Testfråga?')`, [id])
            const choice = (await pool.query(`INSERT INTO ${table}_choices (exercise_id, position, text, is_correct)
                VALUES ($1, 1, 'Test', true) RETURNING id`, [id])).rows[0].id
            await pool.query(`INSERT INTO ${table}_answers (child_profile_id, exercise_id, choice_id, run_id, request_id, is_correct)
                VALUES ($1, $2, $3, $4, $5, true)`, [deletedId, id, choice, randomUUID(), randomUUID()])
        }
        for (const exercise of exercises) {
            await pool.query('INSERT INTO exercise_completions (child_profile_id, exercise_id, request_id) VALUES ($1, $2, $3)',
                [deletedId, exercise.id, randomUUID()])
        }
        await pool.query('INSERT INTO exercise_completions (child_profile_id, exercise_id, request_id) VALUES ($1, $2, $3)',
            [keptId, exercises[0].id, randomUUID()])

        await t.test('ägaren kan ta bort profil, historik, svar och träningsinställningar tillsammans', async () => {
            assert.equal((await request(path, { method: 'DELETE', cookie: owner })).status, 204)
            assert.equal((await pool.query('SELECT id FROM child_profiles WHERE id = $1', [deletedId])).rowCount, 0)
            for (const table of ['exercise_completions', 'child_training_preferences', 'child_training_categories',
                'child_reading_preferences', 'reading_answers', 'wordgame_answers']) {
                assert.equal((await pool.query(`SELECT 1 FROM ${table} WHERE child_profile_id = $1`, [deletedId])).rowCount, 0, table)
            }
            assert.equal((await pool.query('SELECT id FROM parent_accounts')).rowCount, 2)
            assert.deepEqual((await pool.query('SELECT id FROM child_profiles ORDER BY id')).rows.map((row) => row.id), [keptId, otherId])
            assert.equal((await pool.query('SELECT 1 FROM exercise_completions WHERE child_profile_id = $1', [keptId])).rowCount, 1)
            assert.equal((await pool.query('SELECT id FROM exercises')).rowCount, 3)
            assert.equal((await request(path, { method: 'DELETE', cookie: owner })).status, 404)
            assert.deepEqual((await (await request('/children', { cookie: owner })).json()).profiles.map((row) => row.id), [keptId])
        })
    } finally {
        if (server) await new Promise((resolve) => server.close(resolve))
        await pool.end()
        if (created) await admin.query(`DROP SCHEMA "${schema}" CASCADE`)
        await admin.end()
    }
})
