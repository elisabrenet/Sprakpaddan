import { runSetup } from './run-setup.js'

await runSetup(
    ['training.sql', 'reading.sql', 'seed-reading-level2.sql', 'seed-reading-pairs.sql'],
    'Läsnivåerna och övningarna för båda nivåerna är klara.',
    'Läsnivåerna kunde inte förberedas:'
)
