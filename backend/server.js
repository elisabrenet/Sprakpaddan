import express from 'express'
import pg from 'pg'
import { createAuthRouter } from './auth.js'
import { createChildrenRouter } from './children.js'
import { listPronunciationExercises } from './training.js'
import { createReadingRouter } from './reading.js'
import { createWordgameRouter } from './wordgame.js'
import { createParentPanelRouter } from './parent-panel.js'

const { Pool } = pg
const pool = new Pool()

const app = express()
const port = 3001

app.use(express.json({ limit: '8kb' }))
app.use('/api/auth', createAuthRouter(pool))
app.use('/api/parent-panel', createParentPanelRouter(pool))
app.use('/api/children', createChildrenRouter(pool))
app.use('/api/reading-exercises', createReadingRouter(pool))
app.use('/api/wordgame-exercises', createWordgameRouter(pool))

pool.on('error', (error) => {
    console.error('Fel i databasanslutningen:', error.code)
})

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' })
})

app.get('/api/sound-categories', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT id, code, name
             FROM sound_categories
             ORDER BY id`
        )

        res.json(result.rows)
    } catch (error) {
        console.error('Kunde inte hämta ljudkategorier:', error.code)

        res.status(500).json({
            error: 'Ljudkategorierna kunde inte hämtas.',
        })
    }
})

app.get('/api/exercises', async (req, res) => {
    const category = req.query.category

    if (
        category !== undefined &&
        (typeof category !== 'string' || category.trim() === '')
    ) {
        return res.status(400).json({
            error: 'Ange en giltig ljudkategori.',
        })
    }

    try {
        res.json(await listPronunciationExercises(pool, category ?? null))
    } catch (error) {
        console.error('Kunde inte hämta övningar:', error.code)

        res.status(500).json({
            error: 'Övningarna kunde inte hämtas.',
        })
    }
})

app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    const status = error.status === 400 || error.status === 413 ? error.status : 500
    res.status(status).json({ error: status === 500 ? 'Ett serverfel inträffade.' : 'Begäran kunde inte läsas.' })
})

app.listen(port, () => {
    console.log(`Backend körs på http://localhost:${port}`)
})
