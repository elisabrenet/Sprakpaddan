import { readFile } from 'node:fs/promises'
import pg from 'pg'

const client = new pg.Client()
try {
    await client.connect()
    await client.query(await readFile(new URL('../db/training.sql', import.meta.url), 'utf8'))
    console.log('Tabellerna för träningsval är klara.')
} catch (error) {
    console.error('Träningstabellerna kunde inte skapas:', error.code ?? 'DATABASE_ERROR')
    process.exitCode = 1
} finally {
    await client.end()
}
