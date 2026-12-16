import { parseId, validId, validUuid } from './validation.js'
import { Router } from 'express'
import { authenticatedParent, protectAccountRequests } from './auth.js'
import { listPronunciationExercises, readTraining, saveTraining } from './training.js'
import { answerReading, readingExercises } from './reading.js'
import { answerWordgame, wordgameExercises } from './wordgame.js'
import { requireParentPanel } from './parent-panel.js'

const avatars = [
    { code: 'frog', name: 'Groda', emoji: '🐸' },
    { code: 'cat', name: 'Katt', emoji: '🐱' },
    { code: 'fox', name: 'Räv', emoji: '🦊' },
    { code: 'bear', name: 'Björn', emoji: '🐻' },
    { code: 'owl', name: 'Uggla', emoji: '🦉' },
]

function profileInput(body) {
    if (typeof body?.nickname !== 'string' || typeof body?.avatar !== 'string') return null
    const nickname = body.nickname.trim()
    if (nickname.length < 1 || nickname.length > 30 || /[\u0000-\u001f\u007f]/.test(nickname)) return null
    if (!avatars.some((avatar) => avatar.code === body.avatar)) return null
    return { nickname, avatar: body.avatar }
}

export function createChildrenRouter(pool) {
    const router = Router()
    router.use(protectAccountRequests())
    router.use(async (req, res, next) => {
        const parent = await authenticatedParent(pool, req)
        if (!parent) return res.status(401).json({ error: 'Logga in för att hantera barnprofiler.' })
        req.parentAccount = parent
        next()
    })

    router.use((req, res, next) => {
        const path = req.path.replace(/\/+$/, '') || '/'
        const admin = (req.method === 'POST' && path === '/') || req.method === 'PATCH' || req.method === 'PUT' || req.method === 'DELETE'
            || (req.method === 'GET' && /\/(completions|reading-settings)$/.test(path))
        return admin ? requireParentPanel(pool, req, res, next) : next()
    })

    router.get('/', async (req, res) => {
        const result = await pool.query(
            `SELECT id, nickname, avatar FROM child_profiles
             WHERE parent_account_id = $1 ORDER BY created_at, id`,
            [req.parentAccount.id]
        )
        res.json({ profiles: result.rows, avatars })
    })

    router.post('/', async (req, res) => {
        const input = profileInput(req.body)
        if (!input) {
            return res.status(400).json({ error: 'Ange ett smeknamn med 1–30 tecken och välj en avatar.' })
        }
        const result = await pool.query(
            `INSERT INTO child_profiles (parent_account_id, nickname, avatar)
             VALUES ($1, $2, $3) RETURNING id, nickname, avatar`,
            [req.parentAccount.id, input.nickname, input.avatar]
        )
        res.status(201).json({ profile: result.rows[0] })
    })

    router.patch('/:id', async (req, res) => {
        const id = parseId(req.params.id)
        if (!validId(id)) {
            return res.status(400).json({ error: 'Ogiltig barnprofil.' })
        }
        const input = profileInput(req.body)
        if (!input) {
            return res.status(400).json({ error: 'Ange ett smeknamn med 1–30 tecken och välj en avatar.' })
        }
        const result = await pool.query(
            `UPDATE child_profiles SET nickname = $1, avatar = $2
             WHERE id = $3 AND parent_account_id = $4
             RETURNING id, nickname, avatar`,
            [input.nickname, input.avatar, id, req.parentAccount.id]
        )
        if (!result.rows[0]) return res.status(404).json({ error: 'Barnprofilen kunde inte hittas.' })
        res.json({ profile: result.rows[0] })
    })

    async function ownProfile(req, res, next) {
        const id = parseId(req.params.id)
        if (!validId(id)) {
            return res.status(400).json({ error: 'Ogiltig barnprofil.' })
        }
        const result = await pool.query(
            'SELECT id FROM child_profiles WHERE id = $1 AND parent_account_id = $2',
            [id, req.parentAccount.id]
        )
        if (!result.rows[0]) return res.status(404).json({ error: 'Barnprofilen kunde inte hittas.' })
        req.childProfileId = id
        next()
    }

    router.delete('/:id', ownProfile, async (req, res) => {
        const result = await pool.query(
            'DELETE FROM child_profiles WHERE id = $1 AND parent_account_id = $2 RETURNING id',
            [req.childProfileId, req.parentAccount.id]
        )
        if (!result.rows[0]) return res.status(404).json({ error: 'Barnprofilen kunde inte hittas.' })
        res.sendStatus(204)
    })

    router.get('/:id/training', ownProfile, async (req, res) => {
        res.json(await readTraining(pool, req.childProfileId))
    })

    router.put('/:id/training', ownProfile, async (req, res) => {
        const result = await saveTraining(pool, req.childProfileId, req.parentAccount.id, req.body)
        if (result.error) return res.status(result.status).json({ error: result.error })
        res.json(result.settings)
    })

    router.get('/:id/exercises', ownProfile, async (req, res) => {
        const category = req.query.category
        if (category !== undefined && (typeof category !== 'string' || category.trim() === '')) {
            return res.status(400).json({ error: 'Ange en giltig ljudkategori.' })
        }
        res.json(await listPronunciationExercises(pool, category ?? null, req.childProfileId))
    })

    router.get('/:id/reading-settings', ownProfile, async (req, res) => {
        const result = await pool.query('SELECT difficulty FROM child_reading_preferences WHERE child_profile_id = $1', [req.childProfileId])
        res.json({ difficulty: result.rows[0]?.difficulty ?? 1 })
    })

    router.put('/:id/reading-settings', ownProfile, async (req, res) => {
        if (req.body?.difficulty !== 1 && req.body?.difficulty !== 2) {
            return res.status(400).json({ error: 'Välj nivå 1 eller nivå 2.' })
        }
        await pool.query(
            `INSERT INTO child_reading_preferences (child_profile_id, difficulty) VALUES ($1, $2)
             ON CONFLICT (child_profile_id) DO UPDATE SET difficulty = EXCLUDED.difficulty`,
            [req.childProfileId, req.body.difficulty]
        )
        res.json({ difficulty: req.body.difficulty })
    })

    router.get('/:id/reading-exercises', ownProfile, async (req, res) => {
        res.json(await readingExercises(pool, req.childProfileId))
    })

    router.post('/:id/reading-exercises/:exerciseId/answers', ownProfile, async (req, res) => {
        const id = parseId(req.params.exerciseId)
        const response = await answerReading(pool, id, req.body, req.childProfileId, req.parentAccount.id)
        res.status(response.status).json(response.error ? { error: response.error } : response.result)
    })

    router.get('/:id/wordgame-exercises', ownProfile, async (req, res) => {
        res.json(await wordgameExercises(pool, req.childProfileId))
    })

    router.post('/:id/wordgame-exercises/:exerciseId/answers', ownProfile, async (req, res) => {
        const id = parseId(req.params.exerciseId)
        const response = await answerWordgame(pool, id, req.body, req.childProfileId, req.parentAccount.id)
        res.status(response.status).json(response.error ? { error: response.error } : response.result)
    })

    router.post('/:id/completions', ownProfile, async (req, res) => {
        const { exerciseId, requestId } = req.body ?? {}
        if (!validId(exerciseId) || !validUuid(requestId)) {
            return res.status(400).json({ error: 'Övningen kunde inte sparas. Försök igen.' })
        }
        const result = await pool.query(
            `INSERT INTO exercise_completions (child_profile_id, exercise_id, request_id)
             SELECT $1, id, $3 FROM exercises WHERE id = $2 AND exercise_type = 'pronunciation'
             ON CONFLICT (child_profile_id, request_id) DO NOTHING
             RETURNING id, exercise_id AS "exerciseId", completed_at AS "completedAt"`,
            [req.childProfileId, exerciseId, requestId]
        )
        if (result.rows[0]) return res.status(201).json({ completion: result.rows[0] })

        // Ett omskickat anrop återanvänder samma registrering.
        const existing = await pool.query(
            `SELECT id, exercise_id AS "exerciseId", completed_at AS "completedAt"
             FROM exercise_completions WHERE child_profile_id = $1 AND request_id = $2`,
            [req.childProfileId, requestId]
        )
        if (existing.rows[0]?.exerciseId === exerciseId) {
            return res.json({ completion: existing.rows[0] })
        }
        if (existing.rows[0]) {
            return res.status(409).json({ error: 'Övningen kunde inte sparas. Välj meningen på nytt.' })
        }
        res.status(400).json({ error: 'Uttalsövningen kunde inte hittas.' })
    })

    router.get('/:id/completions', ownProfile, async (req, res) => {
        const summary = await pool.query(
            `SELECT count(*)::int AS total, count(DISTINCT exercise_id)::int AS "uniqueExercises"
             FROM exercise_completions WHERE child_profile_id = $1`,
            [req.childProfileId]
        )
        const recent = await pool.query(
            `SELECT c.id, e.text, e.exercise_type AS "exerciseType",
                    c.reading_attempts AS "readingAttempts", c.wordgame_attempts AS "wordgameAttempts",
                    c.completed_at AS "completedAt"
             FROM exercise_completions c JOIN exercises e ON e.id = c.exercise_id
             WHERE c.child_profile_id = $1
             ORDER BY c.completed_at DESC, c.id DESC LIMIT 10`,
            [req.childProfileId]
        )
        res.json({ ...summary.rows[0], recent: recent.rows })
    })

    router.use((error, req, res, next) => {
        if (res.headersSent) return next(error)
        if (error.code === '23505') {
            return res.status(409).json({ error: 'Du har redan en profil med det smeknamnet.' })
        }
        console.error('Barnprofiler kunde inte hanteras:', error.code ?? 'INTERNAL_ERROR')
        res.status(500).json({ error: 'Barnprofilerna kunde inte hanteras. Försök igen senare.' })
    })

    return router
}
