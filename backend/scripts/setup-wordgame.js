import { readFile } from 'node:fs/promises'
import pg from 'pg'

const client = new pg.Client()
try {
    await client.connect()
    await client.query(await readFile(new URL('../db/wordgame.sql', import.meta.url), 'utf8'))
    await client.query(await readFile(new URL('../db/seed-wordgame.sql', import.meta.url), 'utf8'))
    console.log('Ordspelets tabeller och sex bildfrågor är klara.')
} catch (error) {
    console.error('Ordspelet kunde inte förberedas:', error.code ?? 'DATABASE_ERROR')
    process.exitCode = 1
} finally {
    await client.end()
}
