import { Router } from 'express'
import { randomInt, randomUUID } from 'node:crypto'
import { validId, validUuid } from './validation.js'
import { attemptLimit } from './rate-limit.js'
import { listPronunciationExercises } from './training.js'
import { sentenceWordList, matchesSentenceOrder } from '../shared/sentenceWords.js'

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

    router.post('/rounds', attemptLimit(30), async (req, res) => {
        const round = await updatePond(pool, req, async (db) => {
            const available = (await listPronunciationExercises(db, null, req.childProfileId))
                .filter((exercise) => {
                    const words = sentenceWordList(exercise.text)
                    return exercise.audio && words.length > 1 && words.length <= 100
                })
            const exercises = []
            while (exercises.length < 5 && available.length > 0) {
                exercises.push(available.splice(randomInt(available.length), 1)[0])
            }
            if (exercises.length === 0) return { runId: null, exercises }
            const runId = randomUUID()
            await db.query('DELETE FROM sentence_builder_rounds WHERE child_profile_id = $1 AND expires_at <= now()', [req.childProfileId])
            await db.query('INSERT INTO sentence_builder_rounds (child_profile_id, run_id, exercises) VALUES ($1, $2, $3)',
                [req.childProfileId, runId, JSON.stringify(exercises)])
            return { runId, exercises }
        })
        res.status(201).json(round)
    })

    router.post('/rounds/:runId/answers', async (req, res) => {
        const { exerciseId, selected } = req.body ?? {}
        if (!validUuid(req.params.runId) || !validId(exerciseId) || !Array.isArray(selected)
            || selected.length > 100 || !selected.every((id) => Number.isInteger(id) && id >= 0)) {
            return res.status(400).json({ code: 'invalidAnswer' })
        }
        const answer = await updatePond(pool, req, async (db) => {
            const result = await db.query(
                'SELECT exercises, completed_count FROM sentence_builder_rounds WHERE child_profile_id = $1 AND run_id = $2 AND expires_at > now()',
                [req.childProfileId, req.params.runId])
            const round = result.rows[0]
            const index = round?.exercises.findIndex((exercise) => exercise.id === exerciseId) ?? -1
            if (!round || index < 0 || index > round.completed_count) {
                throw Object.assign(new Error(), { status: 409, code: 'invalidRound' })
            }
            const correct = matchesSentenceOrder(sentenceWordList(round.exercises[index].text), selected)
            if (correct && index === round.completed_count) {
                round.completed_count++
                await db.query('UPDATE sentence_builder_rounds SET completed_count = $3 WHERE child_profile_id = $1 AND run_id = $2',
                    [req.childProfileId, req.params.runId, round.completed_count])
            }
            return { correct, completed: round.completed_count === round.exercises.length }
        })
        res.json(answer)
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
            const completed = await db.query(
                `SELECT 1 FROM sentence_builder_rounds WHERE child_profile_id = $1 AND run_id = $2
                 AND completed_count = jsonb_array_length(exercises) AND expires_at > now()`,
                [req.childProfileId, runId])
            if (completed.rowCount === 0) {
                throw Object.assign(new Error(), { status: 409, code: 'roundNotCompleted' })
            }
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
        if ([400, 404, 409].includes(error.status)) return res.status(error.status).json({ code: error.code ?? 'invalidPond' })
        console.error('Dammen kunde inte sparas:', error.code ?? 'INTERNAL_ERROR')
        res.status(500).json({ code: 'pondUnavailable' })
    })
    return router
}
