import { readFile } from 'node:fs/promises'
import pg from 'pg'

const client = new pg.Client()
try {
    await client.connect()
    for (const file of ['training.sql', 'reading.sql', 'seed-reading-level2.sql']) {
        await client.query(await readFile(new URL(`../db/${file}`, import.meta.url), 'utf8'))
    }
    console.log('Läsnivåerna och tre texter för nivå 2 är klara.')
} catch (error) {
    console.error('Läsnivåerna kunde inte förberedas:', error.code ?? 'DATABASE_ERROR')
    process.exitCode = 1
} finally {
    await client.end()
}
