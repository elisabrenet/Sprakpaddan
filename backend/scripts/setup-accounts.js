import { runSetup } from './run-setup.js'

await runSetup(
    ['accounts.sql'],
    'Tabellerna för vuxenkonton och sessioner är klara.',
    'Kontotabellerna kunde inte skapas:'
)
