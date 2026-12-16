import { runSetup } from './run-setup.js'

await runSetup(
    ['progress.sql'],
    'Tabellen för genomförda övningar är klar.',
    'Framstegstabellen kunde inte skapas:'
)
