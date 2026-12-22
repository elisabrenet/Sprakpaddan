export async function listSoundCategories(db) {
    const { rows } = await db.query('SELECT id, code, name FROM sound_categories ORDER BY id')
    return rows
}

export async function readTraining(db, childId) {
    const categories = await listSoundCategories(db)
    const preference = await db.query(
        'SELECT all_categories FROM child_training_preferences WHERE child_profile_id = $1',
        [childId]
    )
    const allCategories = preference.rows[0]?.all_categories ?? true
    const selected = allCategories ? categories : (await db.query(
        `SELECT sc.code FROM child_training_categories c
         JOIN sound_categories sc ON sc.id = c.sound_category_id
         WHERE c.child_profile_id = $1 ORDER BY sc.id`,
        [childId]
    )).rows
    return {
        allCategories,
        categoryCodes: selected.map((category) => category.code),
        categories,
    }
}

export async function saveTraining(pool, childId, parentId, body) {
    if (typeof body?.allCategories !== 'boolean' || !Array.isArray(body.categoryCodes)
        || body.categoryCodes.length > 100
        || !body.categoryCodes.every((code) => typeof code === 'string' && code.trim() !== '')
        || new Set(body.categoryCodes).size !== body.categoryCodes.length
        || (!body.allCategories && body.categoryCodes.length === 0)) {
        return { status: 400, error: 'Välj minst ett ljud eller välj Alla ljud.' }
    }
    const codes = body.allCategories ? [] : body.categoryCodes
    const db = await pool.connect()
    try {
        await db.query('BEGIN')
        // Lås profilen så att samtidiga sparningar ersätter hela urvalet i turordning.
        const owner = await db.query(
            'SELECT id FROM child_profiles WHERE id = $1 AND parent_account_id = $2 FOR UPDATE',
            [childId, parentId]
        )
        if (!owner.rows[0]) {
            await db.query('ROLLBACK')
            return { status: 404, error: 'Barnprofilen kunde inte hittas.' }
        }
        const categories = await db.query('SELECT id FROM sound_categories WHERE code = ANY($1::text[])', [codes])
        if (categories.rows.length !== codes.length) {
            await db.query('ROLLBACK')
            return { status: 400, error: 'En ljudkategori finns inte längre. Ladda om sidan och försök igen.' }
        }
        await db.query(
            `INSERT INTO child_training_preferences (child_profile_id, all_categories) VALUES ($1, $2)
             ON CONFLICT (child_profile_id) DO UPDATE SET all_categories = EXCLUDED.all_categories`,
            [childId, body.allCategories]
        )
        await db.query('DELETE FROM child_training_categories WHERE child_profile_id = $1', [childId])
        await db.query(
            `INSERT INTO child_training_categories (child_profile_id, sound_category_id)
             SELECT $1, id FROM sound_categories WHERE code = ANY($2::text[])`,
            [childId, codes]
        )
        const settings = await readTraining(db, childId)
        await db.query('COMMIT')
        return { status: 200, settings }
    } catch (error) {
        await db.query('ROLLBACK')
        throw error
    } finally {
        db.release()
    }
}

export async function listExercises(db, exerciseType, category = null, childId = null, readingLevel = null) {
    const result = await db.query(
        `WITH training AS (
            SELECT NOT EXISTS (
                SELECT 1 FROM child_training_preferences
                WHERE child_profile_id = $2::integer AND all_categories = false
            ) AS all_categories
         )
         SELECT e.id, e.text, e.difficulty, e.audio_path AS audio
         FROM exercises e CROSS JOIN training t
         WHERE e.exercise_type = $3
           AND ($3 <> 'reading' OR e.difficulty = COALESCE(
               $4::integer,
               (SELECT difficulty FROM child_reading_preferences WHERE child_profile_id = $2), 1))
           AND (
               ($1::text IS NULL AND t.all_categories)
               OR EXISTS (
                   SELECT 1 FROM exercise_sound_categories esc
                   JOIN sound_categories sc ON sc.id = esc.sound_category_id
                   WHERE esc.exercise_id = e.id
                     AND ($1::text IS NULL OR sc.code = $1)
                     AND (
                         t.all_categories OR EXISTS (
                             SELECT 1 FROM child_training_categories c
                             WHERE c.child_profile_id = $2 AND c.sound_category_id = sc.id
                         )
                     )
               )
           )
         ORDER BY e.id`,
        [category, childId, exerciseType, readingLevel]
    )
    return result.rows
}

export function listPronunciationExercises(db, category = null, childId = null) {
    return listExercises(db, 'pronunciation', category, childId)
}
