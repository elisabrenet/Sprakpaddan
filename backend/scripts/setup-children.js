import { readFile } from 'node:fs/promises'
import pg from 'pg'

const client = new pg.Client()
try {
    await client.connect()
    await client.query(await readFile(new URL('../db/children.sql', import.meta.url), 'utf8'))
    console.log('Tabellen för barnprofiler är klar.')
} catch (error) {
    console.error('Barnprofiltabellen kunde inte skapas:', error.code ?? 'DATABASE_ERROR')
    process.exitCode = 1
} finally {
    await client.end()
}
