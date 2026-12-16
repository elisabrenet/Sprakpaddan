import { runSetup } from './run-setup.js'

await runSetup(
    ['wordgame.sql', 'seed-wordgame.sql'],
    'Ordspelets tabeller och sex bildfrågor är klara.',
    'Ordspelet kunde inte förberedas:'
)
