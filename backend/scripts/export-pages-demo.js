import { writeFile } from 'node:fs/promises'
import pg from 'pg'
import { listPronunciationExercises } from '../training.js'
import { choiceExercises } from '../choice-exercises.js'

const pool = new pg.Pool()

try {
    const { rows: categories } = await pool.query(
        'SELECT id, code, name FROM sound_categories ORDER BY id'
    )

    const routes = {
        '/api/sound-categories': categories,
        '/api/exercises': await listPronunciationExercises(pool),
        '/api/reading-exercises': await choiceExercises(pool, 'reading'),
        '/api/wordgame-exercises': await choiceExercises(pool, 'word_game'),
    }

    for (const { code } of categories) {
        routes[`/api/exercises?category=${encodeURIComponent(code)}`] =
            await listPronunciationExercises(pool, code)
    }

    const { rows } = await pool.query(`
        SELECT exercise_id, id FROM reading_choices WHERE is_correct
        UNION ALL
        SELECT exercise_id, id FROM wordgame_choices WHERE is_correct
    `)
    const answers = Object.fromEntries(rows.map(row => [row.exercise_id, row.id]))

    await writeFile(
        new URL('../../frontend/public/demo.json', import.meta.url),
        JSON.stringify({ routes, answers }, null, 2)
    )
} finally {
    await pool.end()
}