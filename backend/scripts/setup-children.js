import { runSetup } from './run-setup.js'

await runSetup(
    ['children.sql'],
    'Tabellen för barnprofiler är klar.',
    'Barnprofiltabellen kunde inte skapas:'
)
