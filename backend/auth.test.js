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
import { listPronunciationExercises } from './training.js'

test('vuxenkonton via HTTP och PostgreSQL', async (t) => {
    const schema = `auth_test_${randomBytes(8).toString('hex')}`
    const admin = new pg.Pool()
    const pool = new pg.Pool({ options: `-c search_path=${schema}` })
    let server
    let created = false

    function app() {
        const instance = express()
        instance.use(express.json({ limit: '8kb' }))
        instance.use('/api/auth', createAuthRouter(pool))
        instance.use('/api/children', createChildrenRouter(pool))
        return instance
    }

    try {
        await admin.query(`CREATE SCHEMA "${schema}"`)
        created = true
        await pool.query(await readFile(new URL('./db/schema.sql', import.meta.url), 'utf8'))
        await pool.query(await readFile(new URL('./db/accounts.sql', import.meta.url), 'utf8'))
        const childrenSql = await readFile(new URL('./db/children.sql', import.meta.url), 'utf8')
        await pool.query(childrenSql)
        await pool.query(childrenSql)
        const progressSql = await readFile(new URL('./db/progress.sql', import.meta.url), 'utf8')
        await pool.query(progressSql)
        await pool.query(progressSql)
        const trainingSql = await readFile(new URL('./db/training.sql', import.meta.url), 'utf8')
        await pool.query(trainingSql)
        await pool.query(trainingSql)
        await pool.query(await readFile(new URL('./db/reading.sql', import.meta.url), 'utf8'))
        await pool.query(await readFile(new URL('./db/wordgame.sql', import.meta.url), 'utf8'))
        const exercises = await pool.query(
            `INSERT INTO exercises (text, exercise_type, difficulty) VALUES
             ('Första testmeningen.', 'pronunciation', 1),
             ('Andra testmeningen.', 'pronunciation', 1),
             ('Läsmeningen.', 'reading', 1),
             ('Gemensam testmening.', 'pronunciation', 1),
             ('Utan kategori.', 'pronunciation', 1) RETURNING id`
        )
        const exerciseId = exercises.rows[0].id
        const otherExerciseId = exercises.rows[1].id
        const readingExerciseId = exercises.rows[2].id
        const sharedExerciseId = exercises.rows[3].id
        const categories = await pool.query(
            `INSERT INTO sound_categories (code, name) VALUES
             ('r', 'R-ljud'), ('sj', 'SJ-ljud'), ('tj', 'TJ-ljud') RETURNING id`
        )
        await pool.query(
            `INSERT INTO exercise_sound_categories (exercise_id, sound_category_id)
             VALUES ($1, $2), ($3, $4), ($5, $2), ($5, $4)`,
            [exerciseId, categories.rows[0].id, otherExerciseId, categories.rows[1].id, sharedExerciseId]
        )
        const completionRequestId = randomUUID()
        server = app().listen(0, '127.0.0.1')
        await once(server, 'listening')
        const base = `http://127.0.0.1:${server.address().port}/api`
        const password = randomBytes(4).toString('hex')
        const email = 'parent@example.test'
        let cookie
        let profileId

        async function request(path, { method = 'GET', body, session = cookie, origin = 'http://localhost:5173', resource = 'auth' } = {}) {
            const panelToken = await grantForSession(pool, session)
            return fetch(`${base}/${resource}${path}`, {
                method,
                headers: {
                    Origin: origin,
                    ...(panelToken ? { 'X-Parent-Unlock': panelToken } : {}),
                    ...(body ? { 'Content-Type': 'application/json' } : {}),
                    ...(session ? { Cookie: session } : {}),
                },
                ...(body ? { body: JSON.stringify(body) } : {}),
            })
        }

        await t.test('utan session visas inget konto', async () => {
            const response = await request('/me')
            assert.equal(response.status, 200)
            assert.equal(response.headers.get('cache-control'), 'no-store')
            assert.deepEqual(await response.json(), { user: null })
        })

        await t.test('validering och ursprung kontrolleras', async () => {
            const invalid = await request('/register', { method: 'POST', body: { email: 'fel', password } })
            assert.equal(invalid.status, 400)
            const short = await request('/register', { method: 'POST', body: { email, password: '1234567' } })
            assert.equal(short.status, 400)
            const long = await request('/register', { method: 'POST', body: { email, password: 'a'.repeat(129) } })
            assert.equal(long.status, 400)
            const blocked = await request('/register', {
                method: 'POST', body: { email, password }, origin: 'https://example.invalid',
            })
            assert.equal(blocked.status, 403)
        })

        await t.test('registrering sparar hash och ger en skyddad sessionscookie', async () => {
            const response = await request('/register', {
                method: 'POST', body: { email: ' PARENT@EXAMPLE.TEST ', password },
            })
            assert.equal(response.status, 201)
            const data = await response.json()
            assert.deepEqual(Object.keys(data.user).sort(), ['email', 'id'])
            assert.equal(data.user.email, email)
            const header = response.headers.get('set-cookie')
            assert.match(header, /HttpOnly/i)
            assert.match(header, /SameSite=Lax/i)
            assert.match(header, /Path=\/api/i)
            cookie = header.split(';')[0]
            const stored = await pool.query('SELECT password_hash FROM parent_accounts')
            assert.notEqual(stored.rows[0].password_hash, password)
            assert.match(stored.rows[0].password_hash, /^scrypt-v1\$/)
            const sessions = await pool.query('SELECT token_hash FROM parent_sessions')
            assert.notEqual(sessions.rows[0].token_hash, cookie.split('=')[1])
            assert.equal((await (await request('/me')).json()).user.email, email)
        })

        await t.test('samma normaliserade e-post kan inte registreras två gånger', async () => {
            const response = await request('/register', { method: 'POST', body: { email, password } })
            assert.equal(response.status, 409)
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM parent_accounts')).rows[0].n, 1)
        })

        await t.test('fel lösenord och okänt konto ger samma fel', async () => {
            const wrong = await request('/login', { method: 'POST', body: { email, password: 'wrong-password-123' } })
            const unknown = await request('/login', { method: 'POST', body: { email: 'unknown@example.test', password } })
            assert.equal(wrong.status, 401)
            assert.equal(unknown.status, 401)
            assert.deepEqual(await wrong.json(), await unknown.json())
        })

        await t.test('inloggning skapar en ny session och återkallar den gamla', async () => {
            const oldCookie = cookie
            const response = await request('/login', { method: 'POST', body: { email, password } })
            assert.equal(response.status, 200)
            cookie = response.headers.get('set-cookie').split(';')[0]
            assert.notEqual(cookie, oldCookie)
            assert.equal((await (await request('/me', { session: oldCookie })).json()).user, null)
            assert.equal((await (await request('/me')).json()).user.email, email)
        })

        await t.test('barnprofiler kräver inloggning och rätt ursprung', async () => {
            const options = { resource: 'children', session: '' }
            assert.equal((await request('', options)).status, 401)
            assert.equal((await request('', { ...options, method: 'POST', body: { nickname: 'Test', avatar: 'frog' } })).status, 401)
            const blocked = await request('', {
                resource: 'children', method: 'POST', origin: 'https://example.invalid',
                body: { nickname: 'Test', avatar: 'frog' },
            })
            assert.equal(blocked.status, 403)
        })

        await t.test('smeknamn och avatar valideras', async () => {
            for (const body of [
                { nickname: '   ', avatar: 'frog' },
                { nickname: 'a'.repeat(31), avatar: 'frog' },
                { nickname: 'Test', avatar: 'unknown' },
                { nickname: 'Test\nProfil', avatar: 'frog' },
            ]) {
                const response = await request('', { resource: 'children', method: 'POST', body })
                assert.equal(response.status, 400)
            }
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM child_profiles')).rows[0].n, 0)
        })

        await t.test('en profil skapas och visas för sitt vuxenkonto', async () => {
            const response = await request('', {
                resource: 'children', method: 'POST',
                body: { nickname: ' Testprofil ', avatar: 'fox', parent_account_id: 999999 },
            })
            assert.equal(response.status, 201)
            const { profile } = await response.json()
            profileId = profile.id
            assert.deepEqual(profile, { id: profileId, nickname: 'Testprofil', avatar: 'fox' })
            const list = await request('', { resource: 'children' })
            assert.equal(list.headers.get('cache-control'), 'no-store')
            const data = await list.json()
            assert.deepEqual(data.profiles, [profile])
            assert.equal(data.avatars.length, 5)
        })

        await t.test('eget smeknamn och avatar kan ändras, dubbletter stoppas', async () => {
            const response = await request(`/${profileId}`, {
                resource: 'children', method: 'PATCH', body: { nickname: 'Stjärnan', avatar: 'owl' },
            })
            assert.equal(response.status, 200)
            assert.deepEqual((await response.json()).profile, { id: profileId, nickname: 'Stjärnan', avatar: 'owl' })
            const duplicate = await request('', {
                resource: 'children', method: 'POST', body: { nickname: 'STJÄRNAN', avatar: 'frog' },
            })
            assert.equal(duplicate.status, 409)
            const invalidId = await request('/2147483648', {
                resource: 'children', method: 'PATCH', body: { nickname: 'Test', avatar: 'frog' },
            })
            assert.equal(invalidId.status, 400)
        })

        await t.test('profiler använder alla ljud som standard och gäster får samma innehåll', async () => {
            const response = await request(`/${profileId}/training`, { resource: 'children' })
            assert.equal(response.status, 200)
            assert.equal(response.headers.get('cache-control'), 'no-store')
            const settings = await response.json()
            assert.equal(settings.allCategories, true)
            assert.deepEqual(settings.categoryCodes, ['r', 'sj', 'tj'])
            assert.equal(settings.categories.length, 3)
            const childExercises = await request(`/${profileId}/exercises`, { resource: 'children' })
            assert.equal((await childExercises.json()).length, 4)
            assert.equal((await listPronunciationExercises(pool)).length, 4)
        })

        await t.test('valt ljud filtrerar Blandat och en ej vald kategori ger inga meningar', async () => {
            const path = `/${profileId}/training`
            const options = { resource: 'children', method: 'PUT' }
            const save = await request(path, { ...options, body: { allCategories: false, categoryCodes: ['r'] } })
            assert.equal(save.status, 200)
            assert.deepEqual((await save.json()).categoryCodes, ['r'])
            const mixed = await request(`/${profileId}/exercises`, { resource: 'children' })
            assert.deepEqual((await mixed.json()).map((exercise) => exercise.id), [exerciseId, sharedExerciseId])
            const blocked = await request(`/${profileId}/exercises?category=sj`, { resource: 'children' })
            assert.deepEqual(await blocked.json(), [])
            assert.equal((await listPronunciationExercises(pool)).length, 4)
            assert.equal((await request(`/${profileId}/exercises?category=r&category=sj`, { resource: 'children' })).status, 400)
            assert.equal((await request(path, { ...options, session: '', body: { allCategories: true, categoryCodes: [] } })).status, 401)
            assert.equal((await request(path, {
                ...options, origin: 'https://example.invalid', body: { allCategories: true, categoryCodes: [] },
            })).status, 403)
            for (const body of [
                { allCategories: false, categoryCodes: [] },
                { allCategories: false, categoryCodes: ['r', 'r'] },
                { allCategories: false, categoryCodes: ['unknown'] },
                { allCategories: 'true', categoryCodes: [] },
            ]) {
                assert.equal((await request(path, { ...options, body })).status, 400)
                const unchanged = await request(path, { resource: 'children' })
                assert.deepEqual((await unchanged.json()).categoryCodes, ['r'])
            }
        })

        await t.test('nya träningsval ersätter gamla atomärt och Alla ljud återställer innehållet', async () => {
            const path = `/${profileId}/training`
            const options = { resource: 'children', method: 'PUT' }
            const save = await request(path, { ...options, body: { allCategories: false, categoryCodes: ['sj'] } })
            assert.equal(save.status, 200)
            const exercises = await request(`/${profileId}/exercises`, { resource: 'children' })
            assert.deepEqual((await exercises.json()).map((exercise) => exercise.id), [otherExerciseId, sharedExerciseId])
            const concurrent = await Promise.all(['r', 'sj'].map((code) => request(path, {
                ...options, body: { allCategories: false, categoryCodes: [code] },
            })))
            assert.ok(concurrent.every((response) => response.status === 200))
            const finalSettings = await (await request(path, { resource: 'children' })).json()
            assert.equal(finalSettings.categoryCodes.length, 1)
            assert.ok(['r', 'sj'].includes(finalSettings.categoryCodes[0]))
            const all = await request(path, { ...options, body: { allCategories: true, categoryCodes: [] } })
            assert.equal(all.status, 200)
            assert.deepEqual((await all.json()).categoryCodes, ['r', 'sj', 'tj'])
            assert.equal((await (await request(`/${profileId}/exercises`, { resource: 'children' })).json()).length, 4)
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM child_training_categories')).rows[0].n, 0)
        })

        await t.test('sparade övningar kräver session, giltig övning och begäran', async () => {
            const options = { resource: 'children', method: 'POST' }
            const path = `/${profileId}/completions`
            const body = { exerciseId, requestId: randomUUID() }
            assert.equal((await request(path, { ...options, session: '', body })).status, 401)
            assert.equal((await request(path, { ...options, body, origin: 'https://example.invalid' })).status, 403)
            for (const invalid of [
                { exerciseId, requestId: 'invalid' },
                { exerciseId: String(exerciseId), requestId: randomUUID() },
                { exerciseId: 2147483647, requestId: randomUUID() },
                { exerciseId: readingExerciseId, requestId: randomUUID() },
            ]) {
                assert.equal((await request(path, { ...options, body: invalid })).status, 400)
            }
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM exercise_completions')).rows[0].n, 0)
        })

        await t.test('en sparad övning kan skickas igen utan dubbla registreringar', async () => {
            const path = `/${profileId}/completions`
            const options = {
                resource: 'children', method: 'POST', body: { exerciseId, requestId: completionRequestId },
            }
            const first = await request(path, options)
            assert.equal(first.status, 201)
            const saved = await first.json()
            assert.equal(saved.completion.exerciseId, exerciseId)
            assert.ok(Number.isFinite(Date.parse(saved.completion.completedAt)))
            const retries = await Promise.all([request(path, options), request(path, options)])
            for (const retry of retries) {
                assert.equal(retry.status, 200)
                assert.deepEqual(await retry.json(), saved)
            }
            const conflict = await request(path, {
                ...options, body: { exerciseId: otherExerciseId, requestId: completionRequestId },
            })
            assert.equal(conflict.status, 409)
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM exercise_completions')).rows[0].n, 1)
        })

        await t.test('nya övningstillfällen räknas och historiken visar de tio senaste', async () => {
            const path = `/${profileId}/completions`
            for (let index = 0; index < 12; index++) {
                const response = await request(path, {
                    resource: 'children', method: 'POST', body: { exerciseId, requestId: randomUUID() },
                })
                assert.equal(response.status, 201)
            }
            const response = await request(path, { resource: 'children' })
            assert.equal(response.headers.get('cache-control'), 'no-store')
            const data = await response.json()
            assert.equal(data.total, 13)
            assert.equal(data.uniqueExercises, 1)
            assert.equal(data.recent.length, 10)
            assert.equal(new Set(data.recent.map((item) => item.id)).size, 10)
            assert.ok(data.recent.every((item) => item.text === 'Första testmeningen.'))
        })

        await t.test('två vuxenkonton har separata profiler och ändringsrättigheter', async () => {
            const response = await request('/register', {
                method: 'POST', session: '', body: { email: 'second@example.test', password },
            })
            assert.equal(response.status, 201)
            const secondCookie = response.headers.get('set-cookie').split(';')[0]
            const options = { resource: 'children', session: secondCookie }
            assert.deepEqual((await (await request('', options)).json()).profiles, [])
            const update = await request(`/${profileId}`, {
                ...options, method: 'PATCH', body: { nickname: 'Annat namn', avatar: 'bear' },
            })
            assert.equal(update.status, 404)
            assert.equal((await request(`/${profileId}/training`, options)).status, 404)
            assert.equal((await request(`/${profileId}/training`, {
                ...options, method: 'PUT', body: { allCategories: false, categoryCodes: ['r'] },
            })).status, 404)
            assert.equal((await request(`/${profileId}/exercises`, options)).status, 404)
            assert.equal((await request(`/${profileId}/completions`, options)).status, 404)
            assert.equal((await request(`/${profileId}/completions`, {
                ...options, method: 'POST', body: { exerciseId, requestId: randomUUID() },
            })).status, 404)
            const create = await request('', {
                ...options, method: 'POST', body: { nickname: 'Stjärnan', avatar: 'cat', parent_account_id: 1 },
            })
            assert.equal(create.status, 201)
            const secondProfileId = (await create.json()).profile.id
            const secondProgress = await request(`/${secondProfileId}/completions`, options)
            assert.deepEqual(await secondProgress.json(), { total: 0, uniqueExercises: 0, recent: [] })
            const secondTraining = await request(`/${secondProfileId}/training`, {
                ...options, method: 'PUT', body: { allCategories: false, categoryCodes: ['sj'] },
            })
            assert.equal(secondTraining.status, 200)
            const firstTraining = await request(`/${profileId}/training`, { resource: 'children' })
            assert.equal((await firstTraining.json()).allCategories, true)
            const firstProfiles = (await (await request('', { resource: 'children' })).json()).profiles
            assert.deepEqual(firstProfiles, [{ id: profileId, nickname: 'Stjärnan', avatar: 'owl' }])
            assert.equal((await (await request('', options)).json()).profiles.length, 1)
        })

        await t.test('en ny appinstans kan läsa samma session från databasen', async () => {
            await request(`/${profileId}/training`, {
                resource: 'children', method: 'PUT', body: { allCategories: false, categoryCodes: ['r'] },
            })
            const other = app().listen(0, '127.0.0.1')
            await once(other, 'listening')
            try {
                const response = await fetch(`http://127.0.0.1:${other.address().port}/api/auth/me`, {
                    headers: { Cookie: cookie },
                })
                assert.equal((await response.json()).user.email, email)
                const profiles = await fetch(`http://127.0.0.1:${other.address().port}/api/children`, {
                    headers: { Cookie: cookie },
                })
                assert.deepEqual((await profiles.json()).profiles, [{ id: profileId, nickname: 'Stjärnan', avatar: 'owl' }])
                const progress = await fetch(`http://127.0.0.1:${other.address().port}/api/children/${profileId}/completions`, {
                    headers: { Cookie: cookie, 'X-Parent-Unlock': await grantForSession(pool, cookie) },
                })
                assert.equal((await progress.json()).total, 13)
                const training = await fetch(`http://127.0.0.1:${other.address().port}/api/children/${profileId}/training`, {
                    headers: { Cookie: cookie },
                })
                assert.deepEqual((await training.json()).categoryCodes, ['r'])
            } finally {
                await new Promise((resolve) => other.close(resolve))
            }
        })

        await t.test('utgången session ger inget konto', async () => {
            await pool.query('UPDATE parent_sessions SET expires_at = now() - interval \'1 second\'')
            const response = await request('/me')
            assert.deepEqual(await response.json(), { user: null })
            assert.match(response.headers.get('set-cookie'), /Expires=Thu, 01 Jan 1970/i)
            assert.equal((await request('', { resource: 'children' })).status, 401)
            assert.equal((await request(`/${profileId}/completions`, { resource: 'children' })).status, 401)
            assert.equal((await request(`/${profileId}/training`, { resource: 'children' })).status, 401)
        })

        await t.test('utloggning återkallar sessionen och kan upprepas', async () => {
            const response = await request('/login', { method: 'POST', body: { email, password } })
            cookie = response.headers.get('set-cookie').split(';')[0]
            assert.equal((await request('/logout', { method: 'POST' })).status, 204)
            assert.deepEqual(await (await request('/me')).json(), { user: null })
            assert.equal((await request('/logout', { method: 'POST' })).status, 204)
            assert.equal((await pool.query('SELECT count(*)::int AS n FROM parent_sessions')).rows[0].n, 0)
        })

        await t.test('många registreringsförsök begränsas', async () => {
            let response
            for (let attempt = 0; attempt < 11; attempt++) {
                response = await request('/register', { method: 'POST', body: { email: 'invalid' } })
                if (response.status === 429) break
            }
            assert.equal(response.status, 429)
            assert.ok(Number(response.headers.get('retry-after')) > 0)
        })
    } finally {
        if (server) await new Promise((resolve) => server.close(resolve))
        await pool.end()
        // Namnet skapas enbart av prefixet ovan och slumpade hextecken.
        if (created) await admin.query(`DROP SCHEMA "${schema}" CASCADE`)
        await admin.end()
    }
})
