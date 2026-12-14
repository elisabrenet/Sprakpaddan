import { createHash, randomBytes } from 'node:crypto'

// Testfixtur: befintliga tester av profiler och övningar körs med upplåst panel.
export async function grantForSession(pool, cookie) {
    const token = /sprakpaddan_session=([a-f0-9]{64})/.exec(cookie ?? '')?.[1]
    if (!token) return undefined
    const session = createHash('sha256').update(token).digest('hex')
    if (!(await pool.query('SELECT 1 FROM parent_sessions WHERE token_hash = $1', [session])).rows[0]) return undefined
    const grant = randomBytes(32).toString('hex')
    await pool.query(`INSERT INTO parent_panel_grants VALUES ($1, $2, now() + interval '1 hour')`,
        [createHash('sha256').update(grant).digest('hex'), session])
    return grant
}
