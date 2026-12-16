# Språkpaddan – frontend

React och TypeScript med Vite. Utseendet finns i `src/App.css` och grundreglerna i `src/index.css`.

Kör kommandona i frontend-mappen:

```powershell
npm install
npm run dev
```

Backend behöver också köras. Vite skickar `/api` vidare enligt `vite.config.ts`.

- `npm run lint` kontrollerar koden med ESLint.
- `npm test` kör tester för slumpning och ordljud.
- `npm run build` typkontrollerar och bygger appen till `dist`.
- `npm run audio:words` kopplar filnamnen i `public/audio/words` till `src/data/wordAudio.json`. Körs även automatiskt före start, test och bygge.

Övningskomponenterna ligger i `src/components`. Lästräning och ordspel använder samma `ChoiceExercise`. Gemensamma profiltyper finns i `profileTypes.ts` och text-/slumpningsfunktioner i `src/utils`.

Bilder ligger i `public/img` och `public/wordgame`. Ljud ligger i `public/audio`. Frågornas ljudkopplingar finns i `src/data/readingQuestionAudio.json`.
