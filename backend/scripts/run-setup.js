import { readFile } from 'node:fs/promises'
import pg from 'pg'

const setups = {
    'accounts': {
        files: ['accounts.sql'],
        successMessage: 'Tabellerna för vuxenkonton och sessioner är klara.',
        errorMessage: 'Kontotabellerna kunde inte skapas:',
    },
    'children': {
        files: ['children.sql'],
        successMessage: 'Tabellen för barnprofiler är klar.',
        errorMessage: 'Barnprofiltabellen kunde inte skapas:',
    },
    'pond': {
        files: ['pond.sql'],
        successMessage: 'Tabellerna för grodans damm är klara.',
        errorMessage: 'Dammen kunde inte förberedas:',
    },
    'progress': {
        files: ['progress.sql'],
        successMessage: 'Tabellen för genomförda övningar är klar.',
        errorMessage: 'Framstegstabellen kunde inte skapas:',
    },
    'training': {
        files: ['training.sql'],
        successMessage: 'Tabellerna för träningsval är klara.',
        errorMessage: 'Träningstabellerna kunde inte skapas:',
    },
    'reading': {
        files: ['reading.sql', 'seed-reading.sql', 'seed-reading-pairs.sql', 'seed-reading-questions.sql'],
        successMessage: 'Lästräningens tabeller och övningar är klara.',
        errorMessage: 'Lästräningen kunde inte förberedas:',
    },
    'reading-levels': {
        files: ['training.sql', 'reading.sql', 'seed-reading-level2.sql', 'seed-reading-pairs.sql', 'seed-reading-questions.sql'],
        successMessage: 'Läsnivåerna och övningarna för båda nivåerna är klara.',
        errorMessage: 'Läsnivåerna kunde inte förberedas:',
    },
    'wordgame': {
        files: ['wordgame.sql', 'seed-wordgame.sql'],
        successMessage: 'Ordspelets tabeller och bildfrågor är klara.',
        errorMessage: 'Ordspelet kunde inte förberedas:',
    },
}

const task = process.argv[2]
if (!Object.hasOwn(setups, task)) {
    console.error('Välj ett databaskommando: ' + Object.keys(setups).join(', '))
    process.exit(1)
}

await runSetup(setups[task])

async function runSetup({ files, successMessage, errorMessage }) {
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
