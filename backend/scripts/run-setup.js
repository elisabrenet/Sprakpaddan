import { readFile } from 'node:fs/promises'
import pg from 'pg'

export async function runSetup(files, successMessage, errorMessage) {
    const client = new pg.Client()
    try {
        await client.connect()
        for (const file of files) {
            await client.query(await readFile(new URL(`../db/${file}`, import.meta.url), 'utf8'))
        }
        console.log(successMessage)
    } catch (error) {
        console.error(errorMessage, error.code ?? 'DATABASE_ERROR')
        process.exitCode = 1
    } finally {
        await client.end()
    }
}
