import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout } from 'node:timers/promises'
import test from 'node:test'
import express from 'express'
import { attemptLimit, createApiLimits } from './rate-limit.js'

async function startServer(t, app) {
    const server = app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => new Promise((resolve) => server.close(resolve)))
    const origin = 'http://127.0.0.1:' + server.address().port
    return (path = '/api/exercises', options) => fetch(origin + path, options)
}

async function serverFor(t, limits) {
    const app = express()
    const calls = { parser: 0, handler: 0 }
    app.use('/api', createApiLimits(limits))
    app.use('/api', (req, res, next) => { calls.parser++; next() })
    app.use(express.json({ limit: '8kb' }))
    app.use('/api', (req, res) => { calls.handler++; res.json({ ok: true }) })
    app.get('/audio/test.mp3', (req, res) => res.send('test audio'))
    app.use((error, req, res, next) => res.status(error.status ?? 500).json({ error: 'Ogiltigt anrop.' }))
    return { request: await startServer(t, app), calls }
}

test('högst 300 API-anrop per minut och ljudfiler påverkas inte', async (t) => {
    const { request, calls } = await serverFor(t)
    for (let i = 0; i < 300; i++) {
        assert.equal((await request('/api/exercises?question=' + i)).status, 200)
    }
    const blocked = await request('/API/children')
    assert.equal(blocked.status, 429)
    assert.equal(calls.parser, 300)
    assert.equal(calls.handler, 300)
    assert.equal(blocked.headers.get('cache-control'), 'no-store')
    assert.ok(Number(blocked.headers.get('retry-after')) >= 1)
    assert.ok(Number(blocked.headers.get('retry-after')) <= 60)
    assert.ok(blocked.headers.get('ratelimit'))
    assert.equal(blocked.headers.get('x-ratelimit-limit'), null)
    assert.deepEqual(await blocked.json(), { error: 'För många försök. Försök igen senare.' })
    assert.equal((await request('/audio/test.mp3')).status, 200)
})

test('högst 60 skrivande anrop per minut över alla API-vägar', async (t) => {
    const { request, calls } = await serverFor(t)
    for (let i = 0; i < 60; i++) {
        assert.equal((await request('/api/children/' + (i + 1) + '/pond/layout', { method: 'POST' })).status, 200)
    }
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
        assert.equal((await request('/api/reading-exercises/1/answers', { method })).status, 429)
    }
    for (const method of ['GET', 'HEAD', 'OPTIONS']) {
        assert.equal((await request('/api/children', { method })).status, 200)
    }
    assert.equal(calls.handler, 63)
})

test('spärren körs före JSON-tolkning och även ogiltiga anrop räknas', async (t) => {
    const { request, calls } = await serverFor(t, { requests: 10, writes: 1 })
    const invalid = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{invalid' }
    assert.equal((await request('/api/children', invalid)).status, 400)
    assert.equal((await request('/api/children', invalid)).status, 429)
    assert.equal(calls.parser, 1)
    assert.equal(calls.handler, 0)
})

test('samtidiga anrop kan inte gå över skrivgränsen', async (t) => {
    const { request, calls } = await serverFor(t, { requests: 20, writes: 3 })
    const responses = await Promise.all(Array.from({ length: 10 }, () => request('/api/children/1/pond/rewards', { method: 'POST' })))
    assert.equal(responses.filter((response) => response.status === 200).length, 3)
    assert.equal(responses.filter((response) => response.status === 429).length, 7)
    assert.equal(calls.handler, 3)
})

test('anrop tillåts igen när tidsfönstret har löpt ut', async (t) => {
    const { request } = await serverFor(t, { requests: 1, writes: 1, windowMs: 300 })
    assert.equal((await request()).status, 200)
    assert.equal((await request()).status, 429)
    await setTimeout(350)
    assert.equal((await request()).status, 200)
})

test('byte av cookie eller egna proxyheaders ger inte en ny kvot', async (t) => {
    // Paketet varnar för otillförlitliga proxyheaders; Express litar inte på dem.
    const warnings = t.mock.method(console, 'error', () => {})
    const { request, calls } = await serverFor(t, { requests: 1 })
    assert.equal((await request()).status, 200)
    for (const headers of [{ Cookie: 'other=session' }, { 'X-Forwarded-For': '203.0.113.8' }, { Forwarded: 'for=203.0.113.9' }]) {
        assert.equal((await request('/api/exercises', { headers })).status, 429)
    }
    assert.equal(calls.handler, 1)
    for (const call of warnings.mock.calls) {
        assert.match(call.arguments[0].code, /^ERR_ERL_(UNEXPECTED_X_FORWARDED_FOR|FORWARDED_HEADER)$/)
    }
})

test('försöksgränserna använder fortfarande femton minuter', async (t) => {
    const app = express()
    app.post('/login', attemptLimit(2), (req, res) => res.json({ ok: true }))
    const request = await startServer(t, app)
    assert.equal((await request('/login', { method: 'POST' })).status, 200)
    assert.equal((await request('/login', { method: 'POST' })).status, 200)
    const blocked = await request('/login', { method: 'POST' })
    assert.equal(blocked.status, 429)
    assert.ok(Number(blocked.headers.get('retry-after')) > 60)
    assert.ok(Number(blocked.headers.get('retry-after')) <= 900)
})
