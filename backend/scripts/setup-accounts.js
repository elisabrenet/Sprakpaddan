import { readFile } from 'node:fs/promises'
import pg from 'pg'

const client = new pg.Client()
try {
    await client.connect()
    await client.query(await readFile(new URL('../db/accounts.sql', import.meta.url), 'utf8'))
    console.log('Tabellerna för vuxenkonton och sessioner är klara.')
} catch (error) {
    console.error('Kontotabellerna kunde inte skapas:', error.code ?? 'DATABASE_ERROR')
    process.exitCode = 1
} finally {
    await client.end()
}
