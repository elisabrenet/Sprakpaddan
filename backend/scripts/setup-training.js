import { runSetup } from './run-setup.js'

await runSetup(
    ['training.sql'],
    'Tabellerna för träningsval är klara.',
    'Träningstabellerna kunde inte skapas:'
)
