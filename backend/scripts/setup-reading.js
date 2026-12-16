import { runSetup } from './run-setup.js'

await runSetup(
    ['reading.sql', 'seed-reading.sql', 'seed-reading-pairs.sql'],
    'Lästräningens tabeller och övningar är klara.',
    'Lästräningen kunde inte förberedas:'
)
