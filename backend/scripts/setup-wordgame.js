import { runSetup } from './run-setup.js'

await runSetup(
    ['wordgame.sql', 'seed-wordgame.sql'],
    'Ordspelets tabeller och bildfrågor är klara.',
    'Ordspelet kunde inte förberedas:'
)
