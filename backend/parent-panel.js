import { createHash, randomBytes } from 'node:crypto'
import { Router } from 'express'
import { attemptLimit } from './rate-limit.js'
import { authenticatedParent, hashPassword, protectAccountRequests, sessionHash, verifyPassword } from './auth.js'

const digest = (token) => createHash('sha256').update(token).digest('hex')
const tokenFrom = (req) => /^[a-f0-9]{64}$/.test(req.get('X-Parent-Unlock') ?? '') ? req.get('X-Parent-Unlock') : null

export async function requireParentPanel(pool, req, res, next) {
    const token = tokenFrom(req)
    const result = token && await pool.query(
        `SELECT 1 FROM parent_panel_grants g JOIN parent_sessions s ON s.token_hash = g.session_hash
         WHERE g.token_hash = $1 AND g.session_hash = $2 AND g.expires_at > now() AND s.expires_at > now()`,
        [digest(token), sessionHash(req)]
    )
    if (!result?.rows[0]) return res.status(403).json({ code: 'PARENT_LOCKED', error: 'Ange föräldrakoden för att öppna inställningarna.' })
    next()
}

export function createParentPanelRouter(pool) {
    const router = Router()
    router.use(protectAccountRequests())
    router.use(async (req, res, next) => {
        const user = await authenticatedParent(pool, req)
        if (!user) return res.status(401).json({ error: 'Logga in på vuxenkontot först.' })
        req.panelParent = user
        next()
    })
    router.get('/', async (req, res) => {
        const result = await pool.query('SELECT 1 FROM parent_panel_codes WHERE parent_account_id = $1', [req.panelParent.id])
        res.json({ configured: result.rowCount > 0 })
    })
    router.post('/lock', async (req, res) => {
        const token = tokenFrom(req)
        if (token) await pool.query('DELETE FROM parent_panel_grants WHERE token_hash = $1 AND session_hash = $2', [digest(token), sessionHash(req)])
        res.sendStatus(204)
    })
    router.post('/unlock', attemptLimit(10), async (req, res) => {
        const code = typeof req.body?.code === 'string' ? req.body.code.trim().normalize('NFC') : ''
        if (code.length < 4 || code.length > 64) return res.status(400).json({ error: 'Använd 4–64 tecken, till exempel fyra siffror eller ett ord.' })
        const setup = req.body.setup === true
        if (setup) {
            const existing = await pool.query('SELECT 1 FROM parent_panel_codes WHERE parent_account_id = $1', [req.panelParent.id])
            if (existing.rowCount > 0) {
                const password = req.body.password
                if (typeof password !== 'string' || password.length > 128) return res.status(400).json({ error: 'Ange vuxenkontots lösenord för att återställa koden.' })
                const account = await pool.query('SELECT password_hash FROM parent_accounts WHERE id = $1', [req.panelParent.id])
                if (!await verifyPassword(password, account.rows[0].password_hash)) return res.status(403).json({ error: 'Fel lösenord till vuxenkontot.' })
            }
            const hash = await hashPassword(code)
            if (existing.rowCount > 0) {
                await pool.query('UPDATE parent_panel_codes SET code_hash = $2 WHERE parent_account_id = $1', [req.panelParent.id, hash])
            } else {
                const inserted = await pool.query(`INSERT INTO parent_panel_codes VALUES ($1, $2)
                    ON CONFLICT (parent_account_id) DO NOTHING RETURNING parent_account_id`, [req.panelParent.id, hash])
                if (inserted.rowCount === 0) return res.status(409).json({ error: 'En föräldrakod har redan valts. Öppna föräldravyn igen.' })
            }
            await pool.query(`DELETE FROM parent_panel_grants WHERE session_hash IN
                (SELECT token_hash FROM parent_sessions WHERE parent_account_id = $1)`, [req.panelParent.id])
        } else {
            const result = await pool.query('SELECT code_hash FROM parent_panel_codes WHERE parent_account_id = $1', [req.panelParent.id])
            if (!await verifyPassword(code, result.rows[0]?.code_hash)) return res.status(403).json({ error: 'Fel föräldrakod. Försök igen.' })
        }
        const token = randomBytes(32).toString('hex')
        await pool.query('DELETE FROM parent_panel_grants WHERE expires_at <= now()')
        await pool.query(`INSERT INTO parent_panel_grants VALUES ($1, $2, now() + interval '1 hour')`, [digest(token), sessionHash(req)])
        res.json({ token })
    })
    router.use((error, req, res, next) => {
        if (res.headersSent) return next(error)
        res.status(error.status === 429 ? 429 : 500).json({ error: error.status === 429 ? error.message : 'Föräldrakoden kunde inte kontrolleras. Försök igen.' })
    })
    return router
}
