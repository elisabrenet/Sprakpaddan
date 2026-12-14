import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'
import test from 'node:test'
import express from 'express'
import pg from 'pg'
import { createAuthRouter } from './auth.js'
import { createChildrenRouter } from './children.js'
import { createParentPanelRouter } from './parent-panel.js'

test('föräldrapanelens kod och behörigheter', async (t) => {
    const schema = `panel_test_${randomBytes(8).toString('hex')}`
    const admin = new pg.Pool()
    const pool = new pg.Pool({ options: `-c search_path=${schema}` })
    let server
    try {
        await admin.query(`CREATE SCHEMA "${schema}"`)
        for (const file of ['schema.sql', 'accounts.sql', 'accounts.sql', 'children.sql', 'progress.sql', 'training.sql', 'reading.sql', 'wordgame.sql', 'seed.sql']) {
            await pool.query(await readFile(new URL(`./db/${file}`, import.meta.url), 'utf8'))
        }
        const app = express()
        app.use(express.json())
        app.use('/api/auth', createAuthRouter(pool))
        app.use('/api/children', createChildrenRouter(pool))
        app.use('/api/parent-panel', createParentPanelRouter(pool))
        server = app.listen(0, '127.0.0.1')
        await once(server, 'listening')
        const base = `http://127.0.0.1:${server.address().port}/api`
        let cookie
        let token
        const password = 'Test-panel-password-2026'
        async function request(path, { method = 'GET', body, session = cookie, grant = token } = {}) {
            return fetch(base + path, { method, headers: {
                Origin: 'http://localhost:5173', ...(session ? { Cookie: session } : {}),
                ...(grant ? { 'X-Parent-Unlock': grant } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}),
            }, ...(body ? { body: JSON.stringify(body) } : {}) })
        }
        await t.test('session krävs och panelen är låst efter inloggning', async () => {
            assert.equal((await request('/parent-panel')).status, 401)
            const response = await request('/auth/register', { method: 'POST', body: { email: 'panel@example.test', password } })
            cookie = response.headers.get('set-cookie').split(';')[0]
            assert.deepEqual(await (await request('/parent-panel')).json(), { configured: false })
            assert.equal((await request('/children', { method: 'POST', body: { nickname: 'Test', avatar: 'frog' } })).status, 403)
        })
        await t.test('första kodvalet kräver minst fyra tecken och inget kontolösenord', async () => {
            assert.equal((await request('/parent-panel/unlock', { method: 'POST', body: { setup: true, code: '123' } })).status, 400)
            const response = await request('/parent-panel/unlock', { method: 'POST', body: { setup: true, code: '1234' } })
            assert.equal(response.status, 200)
            token = (await response.json()).token
            const hash = (await pool.query('SELECT code_hash FROM parent_panel_codes')).rows[0].code_hash
            assert.ok(hash.startsWith('scrypt-v1$'))
            assert.ok(!hash.includes('1234'))
        })
        await t.test('en befintlig kod kan inte ersättas utan rätt kontolösenord', async () => {
            assert.equal((await request('/parent-panel/unlock', { method: 'POST', body: { setup: true, code: '9876' } })).status, 400)
            assert.equal((await request('/parent-panel/unlock', { method: 'POST', body: { setup: true, code: '9876', password: 'fel' } })).status, 403)
            assert.equal((await request('/parent-panel/unlock', { method: 'POST', body: { code: '9876' } })).status, 403)
        })
        let childId
        await t.test('upplåst panel kan ändra profiler, barnets profilval fungerar utan kod', async () => {
            const response = await request('/children', { method: 'POST', body: { nickname: 'Test', avatar: 'frog' } })
            assert.equal(response.status, 201)
            childId = (await response.json()).profile.id
            assert.equal((await request('/children', { grant: null })).status, 200)
            assert.equal((await request(`/children/${childId}/exercises`, { grant: null })).status, 200)
            for (const suffix of ['completions', 'completions/', 'reading-settings']) {
                assert.equal((await request(`/children/${childId}/${suffix}`, { grant: null })).status, 403)
            }
            assert.equal((await request(`/children/${childId}/training`, { method: 'PUT', grant: null, body: { allCategories: true, categoryCodes: [] } })).status, 403)
        })
        await t.test('låsning återkallar åtkomst och fel kod öppnar inte panelen', async () => {
            assert.equal((await request('/parent-panel/lock', { method: 'POST' })).status, 204)
            assert.equal((await request(`/children/${childId}/completions`)).status, 403)
            assert.equal((await request('/parent-panel/unlock', { method: 'POST', body: { code: '0000' } })).status, 403)
            const response = await request('/parent-panel/unlock', { method: 'POST', body: { code: '1234' } })
            assert.equal(response.status, 200)
            token = (await response.json()).token
            assert.equal((await request(`/children/${childId}/completions`)).status, 200)
        })
        await t.test('ett enkelt ord fungerar och kodbyte återkallar gamla upplåsningar', async () => {
            const old = token
            const response = await request('/parent-panel/unlock', { method: 'POST', body: { setup: true, code: 'groda', password } })
            assert.equal(response.status, 200)
            token = (await response.json()).token
            assert.equal((await request(`/children/${childId}/completions`, { grant: old })).status, 403)
            assert.equal((await request('/parent-panel/unlock', { method: 'POST', body: { code: '1234' } })).status, 403)
            assert.equal((await request('/parent-panel/unlock', { method: 'POST', body: { code: 'groda' } })).status, 200)
        })
        await t.test('en annan session kan inte återanvända upplåsningen', async () => {
            const response = await request('/auth/register', { method: 'POST', session: null, body: { email: 'other-panel@example.test', password } })
            const other = response.headers.get('set-cookie').split(';')[0]
            assert.equal((await request('/children', { method: 'POST', session: other, body: { nickname: 'Fel', avatar: 'frog' } })).status, 403)
            await pool.query("UPDATE parent_panel_grants SET expires_at = now() - interval '1 second'")
            assert.equal((await request(`/children/${childId}/completions`)).status, 403)
        })
    } finally {
        if (server) await new Promise((resolve) => server.close(resolve))
        await pool.end()
        await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`)
        await admin.end()
    }
})
