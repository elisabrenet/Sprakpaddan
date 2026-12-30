import assert from 'node:assert/strict'
import test from 'node:test'
import express from 'express'
import { createSecurityHeaders } from './security-headers.js'
import { createApiLimits } from './rate-limit.js'
import { startServer } from './test-support/http-server.js'

async function serverFor(t, production = false) {
    const app = express()
    app.use(createSecurityHeaders(production))
    app.use('/limited', createApiLimits({ requests: 1, writes: 1 }))
    app.use(express.json({ limit: '8kb' }))
    app.get(['/ok', '/limited'], (req, res) => res.json({ ok: true }))
    app.post('/json', (req, res) => res.json(req.body))
    app.get('/error', () => { throw new Error('test error') })
    app.use((req, res) => res.status(404).json({ error: 'Hittades inte.' }))
    app.use((error, req, res, next) => res.status(error.status ?? 500).json({ error: 'Fel.' }))
    return startServer(t, app)
}

function checkHeaders(response) {
    assert.equal(response.headers.get('x-powered-by'), null)
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(response.headers.get('x-frame-options'), 'DENY')
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
    assert.equal(response.headers.get('cross-origin-resource-policy'), 'same-origin')
    assert.equal(response.headers.get('cross-origin-opener-policy'), 'same-origin')
    assert.equal(response.headers.get('permissions-policy'), 'camera=(), geolocation=(), microphone=(self)')
    const csp = response.headers.get('content-security-policy')
    assert.match(csp, /(?:^|;)default-src 'self'(?:;|$)/)
    assert.match(csp, /(?:^|;)script-src 'self'(?:;|$)/)
    assert.match(csp, /(?:^|;)object-src 'none'(?:;|$)/)
    assert.match(csp, /(?:^|;)frame-ancestors 'none'(?:;|$)/)
    assert.match(csp, /(?:^|;)media-src 'self' blob:(?:;|$)/)
}

test('säkerhetsheaders finns på JSON-svar utan att ändra innehållet', async (t) => {
    const request = await serverFor(t)
    const response = await request('/ok')
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /^application\/json/)
    checkHeaders(response)
    assert.deepEqual(await response.json(), { ok: true })
    const posted = await request('/json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"answer":1}' })
    assert.deepEqual(await posted.json(), { answer: 1 })
})

test('lokal HTTP-utveckling får ingen tvingande HTTPS-policy', async (t) => {
    const request = await serverFor(t)
    const response = await request('/ok')
    assert.equal(response.headers.get('strict-transport-security'), null)
    assert.doesNotMatch(response.headers.get('content-security-policy'), /upgrade-insecure-requests/)
    assert.equal(response.headers.get('location'), null)
})

test('produktion har HTTPS-policy utan preload eller krav på andra underdomäner', async (t) => {
    const request = await serverFor(t, true)
    const response = await request('/ok')
    checkHeaders(response)
    assert.equal(response.headers.get('strict-transport-security'), 'max-age=31536000')
    assert.match(response.headers.get('content-security-policy'), /upgrade-insecure-requests/)
})

test('även 400, 404, 413 och 500 behåller säkerhetsheaders', async (t) => {
    const request = await serverFor(t)
    for (const [path, options, status] of [
        ['/missing', undefined, 404],
        ['/error', undefined, 500],
        ['/json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{invalid' }, 400],
        ['/json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'a'.repeat(9000) }) }, 413],
    ]) {
        const response = await request(path, options)
        assert.equal(response.status, status)
        checkHeaders(response)
    }
})

test('anropsskyddets 429 behåller säkerhetsheaders och väntetid', async (t) => {
    const request = await serverFor(t)
    assert.equal((await request('/limited')).status, 200)
    const blocked = await request('/limited')
    assert.equal(blocked.status, 429)
    checkHeaders(blocked)
    assert.ok(Number(blocked.headers.get('retry-after')) >= 1)
    assert.equal(blocked.headers.get('cache-control'), 'no-store')
})
