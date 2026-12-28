import { writeFile } from 'node:fs/promises'
import pg from 'pg'
import { listPronunciationExercises, listSoundCategories } from '../training.js'
import { choiceExercises } from '../choice-exercises.js'

const pool = new pg.Pool()

try {
    const categories = await listSoundCategories(pool)

    const routes = {
        '/api/sound-categories': categories,
        '/api/exercises': await listPronunciationExercises(pool),
        '/api/reading-exercises': await choiceExercises(pool, 'reading'),
        '/api/reading-exercises?level=2': await choiceExercises(pool, 'reading', null, 2),
        '/api/wordgame-exercises': await choiceExercises(pool, 'word_game'),
    }

    for (const { code } of categories) {
        routes[`/api/exercises?category=${encodeURIComponent(code)}`] =
            await listPronunciationExercises(pool, code)
    }

    const { rows } = await pool.query(`
        SELECT exercise_id, array_agg(id ORDER BY id) AS ids FROM (
            SELECT exercise_id, id FROM reading_choices WHERE is_correct
            UNION ALL
            SELECT exercise_id, id FROM wordgame_choices WHERE is_correct
        ) correct_choices GROUP BY exercise_id
    `)
    const answers = Object.fromEntries(rows.map(row => [row.exercise_id, row.ids]))

    await writeFile(
        new URL('../../frontend/public/demo.json', import.meta.url),
        JSON.stringify({ routes, answers }, null, 2)
    )
} finally {
    await pool.end()
}