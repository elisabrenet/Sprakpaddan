import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { Router } from 'express'

const derive = promisify(scrypt)
const cookieName = 'sprakpaddan_session'
const sessionDuration = 7 * 24 * 60 * 60 * 1000
const scryptOptions = { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }
let activeHashes = 0

async function passwordKey(password, salt) {
    // Begränsa samtidiga minneskrävande lösenordsberäkningar.
    if (activeHashes >= 4) {
        const error = new Error('Servern är upptagen. Försök igen om en stund.')
        error.status = 429
        throw error
    }

    activeHashes++
    try {
        return await derive(password, salt, 64, scryptOptions)
    } finally {
        activeHashes--
    }
}

export async function hashPassword(password) {
    const salt = randomBytes(16)
    const key = await passwordKey(password, salt)
    return `scrypt-v1$${salt.toString('hex')}$${key.toString('hex')}`
}

export async function verifyPassword(password, storedHash) {
    const [, salt, key] = storedHash?.split('$') ?? []
    const validHash = storedHash?.startsWith('scrypt-v1$')
        && /^[a-f0-9]{32}$/.test(salt ?? '')
        && /^[a-f0-9]{128}$/.test(key ?? '')
    // Även ett okänt konto gör en lika dyr beräkning.
    const candidate = await passwordKey(password, validHash ? Buffer.from(salt, 'hex') : Buffer.alloc(16))
    return Boolean(validHash && timingSafeEqual(candidate, Buffer.from(key, 'hex')))
}

function sessionToken(req) {
    const cookie = req.headers.cookie?.split(';')
        .map((value) => value.trim())
        .find((value) => value.startsWith(`${cookieName}=`))
    const token = cookie?.slice(cookieName.length + 1)
    return /^[a-f0-9]{64}$/.test(token ?? '') ? token : null
}

function tokenHash(token) {
    return createHash('sha256').update(token).digest('hex')
}

export function sessionHash(req) {
    const token = sessionToken(req)
    return token ? tokenHash(token) : null
}

export function attemptLimit(maxAttempts) {
    const attempts = new Map()
    const windowMs = 15 * 60 * 1000

    return (req, res, next) => {
        const now = Date.now()
        for (const [ip, entry] of attempts) {
            if (entry.expires <= now) attempts.delete(ip)
        }
        let entry = attempts.get(req.ip)
        if (!entry) {
            if (attempts.size >= 10000) {
                return res.status(429).json({ error: 'För många försök. Försök igen senare.' })
            }
            entry = { count: 0, expires: now + windowMs }
            attempts.set(req.ip, entry)
        }
        if (++entry.count > maxAttempts) {
            res.set('Retry-After', String(Math.ceil((entry.expires - now) / 1000)))
            return res.status(429).json({ error: 'För många försök. Vänta 15 minuter och försök igen.' })
        }
        next()
    }
}

function credentials(body) {
    if (typeof body?.email !== 'string' || typeof body?.password !== 'string') return null
    const email = body.email.trim().toLowerCase()
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null
    if (body.password.length < 12 || body.password.length > 128) return null
    return { email, password: body.password }
}

export function protectAccountRequests() {
    const production = process.env.NODE_ENV === 'production'
    if (production && !process.env.APP_ORIGIN) {
        throw new Error('APP_ORIGIN måste anges i produktionsmiljön.')
    }
    const origins = new Set(process.env.APP_ORIGIN
        ? [new URL(process.env.APP_ORIGIN).origin]
        : ['http://localhost:5173', 'http://127.0.0.1:5173'])
    return (req, res, next) => {
        res.set('Cache-Control', 'no-store')
        if (req.method !== 'GET' && !origins.has(req.get('origin'))) {
            return res.status(403).json({ error: 'Begäran måste komma från appen.' })
        }
        next()
    }
}

export async function authenticatedParent(pool, req) {
    const token = sessionToken(req)
    if (!token) return null
    const result = await pool.query(
        `SELECT p.id, p.email FROM parent_accounts p
         JOIN parent_sessions s ON s.parent_account_id = p.id
         WHERE s.token_hash = $1 AND s.expires_at > now()`,
        [tokenHash(token)]
    )
    return result.rows[0] ?? null
}

export function createAuthRouter(pool) {
    const router = Router()
    const cookieOptions = {
        httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/api',
    }
    router.use(protectAccountRequests())

    async function createSession(db, userId, req) {
        const token = randomBytes(32).toString('hex')
        const oldToken = sessionToken(req)
        if (oldToken) {
            await db.query('DELETE FROM parent_sessions WHERE token_hash = $1', [tokenHash(oldToken)])
        }
        await db.query('DELETE FROM parent_sessions WHERE expires_at <= now()')
        await db.query(
            `INSERT INTO parent_sessions (token_hash, parent_account_id, expires_at)
             VALUES ($1, $2, $3)`,
            [tokenHash(token), userId, new Date(Date.now() + sessionDuration)]
        )
        return token
    }

    router.post('/register', attemptLimit(10), async (req, res) => {
        const input = credentials(req.body)
        if (!input) {
            return res.status(400).json({ error: 'Ange en giltig e-postadress och ett lösenord med 12–128 tecken.' })
        }

        const passwordHash = await hashPassword(input.password)
        const db = await pool.connect()
        try {
            await db.query('BEGIN')
            const result = await db.query(
                `INSERT INTO parent_accounts (email, password_hash)
                 VALUES ($1, $2) RETURNING id, email`,
                [input.email, passwordHash]
            )
            const user = result.rows[0]
            const token = await createSession(db, user.id, req)
            await db.query('COMMIT')
            res.cookie(cookieName, token, { ...cookieOptions, maxAge: sessionDuration })
            res.status(201).json({ user })
        } catch (error) {
            await db.query('ROLLBACK')
            if (error.code === '23505') {
                return res.status(409).json({ error: 'E-postadressen används redan. Prova att logga in.' })
            }
            throw error
        } finally {
            db.release()
        }
    })

    router.post('/login', attemptLimit(20), async (req, res) => {
        const input = credentials(req.body)
        if (!input) {
            return res.status(400).json({ error: 'Ange en giltig e-postadress och ett lösenord med 12–128 tecken.' })
        }
        const result = await pool.query(
            'SELECT id, email, password_hash FROM parent_accounts WHERE email = $1',
            [input.email]
        )
        const account = result.rows[0]
        if (!await verifyPassword(input.password, account?.password_hash)) {
            return res.status(401).json({ error: 'Fel e-postadress eller lösenord.' })
        }
        const token = await createSession(pool, account.id, req)
        res.cookie(cookieName, token, { ...cookieOptions, maxAge: sessionDuration })
        res.json({ user: { id: account.id, email: account.email } })
    })

    router.get('/me', async (req, res) => {
        const user = await authenticatedParent(pool, req)
        if (!user) res.clearCookie(cookieName, cookieOptions)
        res.json({ user })
    })

    router.post('/logout', async (req, res) => {
        const token = sessionToken(req)
        if (token) {
            await pool.query('DELETE FROM parent_sessions WHERE token_hash = $1', [tokenHash(token)])
        }
        res.clearCookie(cookieName, cookieOptions)
        res.sendStatus(204)
    })

    router.use((error, req, res, next) => {
        if (res.headersSent) return next(error)
        if (error.status === 429) {
            res.set('Retry-After', '5')
            return res.status(429).json({ error: error.message })
        }
        console.error('Kontofunktionen misslyckades:', error.code ?? 'INTERNAL_ERROR')
        res.status(500).json({ error: 'Kontotjänsten kunde inte nås. Försök igen senare.' })
    })

    return router
}
