import { Router } from 'express'
import { protectAccountRequests } from './auth.js'
import { listExercises } from './training.js'

// SQL-namnen kommer enbart från denna fasta lista, aldrig från användarens indata.
const kinds = {
    reading: { table: 'reading', attempts: 'reading_attempts' },
    word_game: { table: 'wordgame', attempts: 'wordgame_attempts' },
}
function config(kind) {
    if (!Object.hasOwn(kinds, kind)) throw new Error('Okänd övningstyp')
    return kinds[kind]
}

const validId = (value) => Number.isInteger(value) && value > 0 && value <= 2147483647
const validUuid = (value) => typeof value === 'string'
    && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value)

export async function choiceExercises(db, kind, childId = null) {
    const { table } = config(kind)
    const exercises = await listExercises(db, kind, null, childId)
    const questions = await db.query(
        `SELECT q.exercise_id, q.question, e.image_path AS image,
                json_agg(json_build_object('id', c.id, 'text', c.text) ORDER BY c.position) AS choices
         FROM ${table}_questions q JOIN ${table}_choices c ON c.exercise_id = q.exercise_id
         JOIN exercises e ON e.id = q.exercise_id
         WHERE q.exercise_id = ANY($1::integer[])
         GROUP BY q.exercise_id, q.question, e.image_path
         HAVING count(*) = 3 AND count(*) FILTER (WHERE c.is_correct) = 1`,
        [exercises.map((exercise) => exercise.id)]
    )
    const byId = new Map(questions.rows.map((question) => [question.exercise_id, question]))
    return exercises.filter((exercise) => byId.has(exercise.id)).map((exercise) => {
        const question = byId.get(exercise.id)
        // Ordet lagras för historiken men visas inte som facit i bildfrågan.
        const content = kind === 'word_game'
            ? { id: exercise.id, difficulty: exercise.difficulty, image: question.image }
            : exercise
        return { ...content, question: question.question, choices: question.choices }
    })
}

export async function answerChoice(pool, kind, exerciseId, body, childId = null, parentId = null) {
    const { table, attempts: attemptsColumn } = config(kind)
    if (!validId(exerciseId) || !validId(body?.choiceId)
        || (childId !== null && (!validUuid(body?.runId) || !validUuid(body?.requestId)))) {
        return { status: 400, error: 'Svaret kunde inte kontrolleras. Välj ett svar och försök igen.' }
    }
    const choice = await pool.query(
        `SELECT c.is_correct FROM ${table}_choices c JOIN exercises e ON e.id = c.exercise_id
         WHERE c.id = $1 AND c.exercise_id = $2 AND e.exercise_type = $3`,
        [body.choiceId, exerciseId, kind]
    )
    if (!choice.rows[0]) return { status: 400, error: 'Svarsalternativet hör inte till den här övningen.' }
    const correct = choice.rows[0].is_correct
    if (childId === null) return { status: 200, result: { correct, saved: false, choiceId: body.choiceId } }

    const runId = body.runId.toLowerCase()
    const requestId = body.requestId.toLowerCase()
    const db = await pool.connect()
    try {
        await db.query('BEGIN')
        const owner = await db.query(
            'SELECT id FROM child_profiles WHERE id = $1 AND parent_account_id = $2 FOR UPDATE',
            [childId, parentId]
        )
        if (!owner.rows[0]) {
            await db.query('ROLLBACK')
            return { status: 404, error: 'Barnprofilen kunde inte hittas.' }
        }
        const previous = await db.query(
            `SELECT exercise_id, choice_id, run_id FROM ${table}_answers WHERE child_profile_id = $1 AND request_id = $2`,
            [childId, requestId]
        )
        const run = await db.query(
            `SELECT exercise_id, choice_id, is_correct FROM ${table}_answers WHERE child_profile_id = $1 AND run_id = $2 ORDER BY id`,
            [childId, runId]
        )
        const completion = await db.query(
            'SELECT exercise_id FROM exercise_completions WHERE child_profile_id = $1 AND request_id = $2',
            [childId, runId]
        )
        if ((previous.rows[0] && (previous.rows[0].exercise_id !== exerciseId
            || previous.rows[0].choice_id !== body.choiceId || previous.rows[0].run_id !== runId))
            || run.rows.some((answer) => answer.exercise_id !== exerciseId)
            || (completion.rows[0] && completion.rows[0].exercise_id !== exerciseId)) {
            await db.query('ROLLBACK')
            return { status: 409, error: 'Öppna övningen på nytt och försök igen.' }
        }
        const finished = run.rows.find((answer) => answer.is_correct)
        if (finished) {
            await db.query('COMMIT')
            return { status: 200, result: { correct: true, saved: true, attempts: run.rows.length, choiceId: finished.choice_id } }
        }
        if (previous.rows[0]) {
            await db.query('COMMIT')
            return { status: 200, result: { correct: false, saved: false, attempts: run.rows.length, choiceId: body.choiceId } }
        }
        await db.query(
            `INSERT INTO ${table}_answers (child_profile_id, exercise_id, choice_id, run_id, request_id, is_correct)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [childId, exerciseId, body.choiceId, runId, requestId, correct]
        )
        const attempts = run.rows.length + 1
        if (correct) {
            await db.query(
                `INSERT INTO exercise_completions (child_profile_id, exercise_id, request_id, ${attemptsColumn})
                 VALUES ($1, $2, $3, $4) ON CONFLICT (child_profile_id, request_id) DO NOTHING`,
                [childId, exerciseId, runId, attempts]
            )
        }
        await db.query('COMMIT')
        return { status: 200, result: { correct, saved: correct, attempts, choiceId: body.choiceId } }
    } catch (error) {
        await db.query('ROLLBACK')
        throw error
    } finally {
        db.release()
    }
}

export function createChoiceRouter(pool, kind) {
    config(kind)
    const router = Router()
    router.use(protectAccountRequests())
    router.get('/', async (req, res) => res.json(await choiceExercises(pool, kind)))
    router.post('/:exerciseId/answers', async (req, res) => {
        const id = /^[1-9]\d*$/.test(req.params.exerciseId) ? Number(req.params.exerciseId) : NaN
        const response = await answerChoice(pool, kind, id, req.body)
        res.status(response.status).json(response.error ? { error: response.error } : response.result)
    })
    router.use((error, req, res, next) => {
        if (res.headersSent) return next(error)
        console.error('Övningen misslyckades:', error.code ?? 'INTERNAL_ERROR')
        res.status(500).json({ error: 'Övningen kunde inte hanteras. Försök igen senare.' })
    })
    return router
}
