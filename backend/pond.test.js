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
        for (const file of ['schema.sql', 'accounts.sql', 'children.sql', 'pond.sql', 'pond.sql']) {
            await pool.query(await readFile(new URL('./db/' + file, import.meta.url), 'utf8'))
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
        const runId = randomUUID()
        const empty = Array(15).fill(null)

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
        await t.test('belöningen väljs på servern och samma omgång ger bara en sak', async () => {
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
                const response = await request(path + '/rewards', { method: 'POST', cookie: owner, body: { runId: randomUUID() } })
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
            await request(path + '/rewards', { method: 'POST', cookie: owner, body: { runId: randomUUID() } })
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
            for (const table of ['pond_rewards', 'child_ponds']) {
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
                    method: 'POST', cookie: owner, body: { runId: randomUUID() },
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
