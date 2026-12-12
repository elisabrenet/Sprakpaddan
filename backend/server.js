import express from 'express'

const app = express()
const port = 3001

app.use(express.json())

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' })
})

app.listen(port, () => {
    console.log(`Backend körs på http://localhost:${port}`)
})