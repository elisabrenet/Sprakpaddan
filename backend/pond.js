import { Router } from 'express'
import { validUuid } from './validation.js'

const kinds = ['lily', 'flower', 'stone', 'reeds', 'mushroom', 'butterfly']
const slotCount = 15
const centerSlot = 7

async function readPond(db, childId) {
    const rewards = await db.query(
        'SELECT run_id AS id, kind FROM pond_rewards WHERE child_profile_id = $1 ORDER BY earned_at, run_id',
        [childId]
    )
    const pond = await db.query('SELECT layout FROM child_ponds WHERE child_profile_id = $1', [childId])
    return { rewards: rewards.rows, layout: pond.rows[0]?.layout ?? Array(slotCount).fill(null) }
}

async function updatePond(pool, req, change) {
    const db = await pool.connect()
    try {
        await db.query('BEGIN')
        const owner = await db.query(
            'SELECT id FROM child_profiles WHERE id = $1 AND parent_account_id = $2 FOR UPDATE',
            [req.childProfileId, req.parentAccount.id]
        )
        if (!owner.rows[0]) throw Object.assign(new Error(), { status: 404 })
        const result = await change(db)
        await db.query('COMMIT')
        return result
    } catch (error) {
        await db.query('ROLLBACK')
        throw error
    } finally { db.release() }
}

export function createPondRouter(pool) {
    const router = Router()
    router.get('/', async (req, res) => {
        res.json(await readPond(pool, req.childProfileId))
    })

    router.post('/rewards', async (req, res) => {
        const runId = req.body?.runId
        if (!validUuid(runId)) return res.status(400).json({ code: 'invalidReward' })
        const reward = await updatePond(pool, req, async (db) => {
            const previous = await db.query(
                'SELECT kind FROM pond_rewards WHERE child_profile_id = $1 AND run_id = $2',
                [req.childProfileId, runId]
            )
            if (previous.rows[0]) return previous.rows[0]
            const count = await db.query(
                'SELECT count(*)::int AS total, array_agg(DISTINCT kind) AS collected FROM pond_rewards WHERE child_profile_id = $1',
                [req.childProfileId]
            )
            const { total, collected } = count.rows[0]
            const kind = kinds.find((kind) => !collected?.includes(kind)) ?? kinds[total % kinds.length]
            await db.query('INSERT INTO pond_rewards (child_profile_id, run_id, kind) VALUES ($1, $2, $3)',
                [req.childProfileId, runId, kind])
            return { kind }
        })
        res.json(reward)
    })

    router.post('/layout', async (req, res) => {
        const layout = req.body?.layout
        if (!Array.isArray(layout) || layout.length !== slotCount || layout[centerSlot] !== null
            || !layout.every((kind) => kind === null || kinds.includes(kind))) {
            return res.status(400).json({ code: 'invalidLayout' })
        }
        const pond = await updatePond(pool, req, async (db) => {
            const state = await readPond(db, req.childProfileId)
            for (const kind of kinds) {
                if (layout.filter((item) => item === kind).length > state.rewards.filter((item) => item.kind === kind).length) {
                    throw Object.assign(new Error(), { status: 400 })
                }
            }
            await db.query(
                'INSERT INTO child_ponds (child_profile_id, layout) VALUES ($1, $2) ON CONFLICT (child_profile_id) DO UPDATE SET layout = EXCLUDED.layout',
                [req.childProfileId, JSON.stringify(layout)]
            )
            return { ...state, layout }
        })
        res.json(pond)
    })

    router.use((error, req, res, next) => {
        if (res.headersSent) return next(error)
        if (error.status === 400 || error.status === 404) return res.status(error.status).json({ code: 'invalidPond' })
        console.error('Dammen kunde inte sparas:', error.code ?? 'INTERNAL_ERROR')
        res.status(500).json({ code: 'pondUnavailable' })
    })
    return router
}
