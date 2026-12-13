import express from 'express'
import pg from 'pg'

const { Pool } = pg
const pool = new Pool()

const app = express()
const port = 3001

app.use(express.json())

pool.on('error', (error) => {
    console.error('Fel i databasanslutningen:', error.code)
})

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' })
})

app.get('/api/exercises', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT id, text, difficulty, audio_path AS audio
             FROM exercises
             WHERE exercise_type = $1
             ORDER BY id`,
            ['pronunciation']
        )

        res.json(result.rows)
    } catch (error) {
        console.error('Kunde inte hämta övningar:', error.code)

        res.status(500).json({
            error: 'Övningarna kunde inte hämtas.',
        })
    }
})

app.listen(port, () => {
    console.log(`Backend körs på http://localhost:${port}`)
})