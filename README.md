# 🐸 Språkpaddan

Språkpaddan är mitt examensarbete inom frontendutveckling. Det är en webbapp för barn som vill öva på svenska. Barnet kan lyssna på meningar, bygga meningar med ordkort, träna läsförståelse och matcha ord med bilder.

Jag fick idén när jag hjälpte min lillebror med läxorna. Jag ville göra det enkelt för honom att öva hemma i sin egen takt. I den lokala appen kan en förälder skapa barnprofiler, välja träningsljud och läsnivå och följa övningarna i en logg.

---

## Demo

[Prova Språkpaddan på GitHub Pages](https://elisabrenet.github.io/Sprakpaddan/)

I demon kan du prova alla tre övningstyper utan konto. Barnprofiler, inställningar och sparade framsteg finns i den lokala appen med backend och databas. Dammen i demon sparas separat i samma webbläsare.

---

## Funktioner

- **Uttalsträning.** Välj ett ljud eller läget Blandat. Lyssna på hela meningar eller på individuella ord. Du kan spela in dig själv och lyssna på klippet i webbläsaren.
- **Lästräning.** Välj mellan Läs och svara och Bygg en mening. I Läs och svara väljer barnet omgångens längd, läser eller lyssnar på en text och svarar på en fråga. Det finns två nivåer, och på medium får barnet en slumpad fråga av tre möjliga för varje berättelse. I Bygg en mening lyssnar barnet och placerar blandade ordkort i samma ordning, i omgångar med upp till fem meningar. Ordkorten går att lyssna på och ta tillbaka.
- **Ordspel.** Välj ordet som passar bilden eller lyssna på ett ord och hitta rätt bild. Välj tema och träna i korta omgångar med ledtrådar. Ett rätt svar ger 100 poäng och varje fel kostar ett av fyra liv. Samma poäng- och livsystem används i lästräningens Läs och svara.
- **Grodans damm.** En färdig byggomgång ger en av sex saker: näckrosblad, blomma, sten, vass, svamp eller fjäril. Nya sorter som barnet saknar prioriteras. Dammen har 14 platser, direktflytt, platsbyte och möjlighet att ta tillbaka saker till samlingen. Barnet kan följa målen att samla alla sorter och klara tio byggomgångar. Samling, placeringar och mål finns kvar mellan omgångarna. I vanliga appen kräver dammen inloggning och en vald barnprofil. Varje profil har en egen samling och egna placeringar i databasen. Gäster kan öva utan dammbelöningar. Pages-demon har en separat damm som sparas i webbläsaren.
- **Föräldravyn.** Skapa profiler, välj träningsljud och läsnivå och se de senaste registrerade övningarna.
- **Språkval.** Gränssnittet finns på svenska och engelska. Övningarna är på svenska.
- **Skärmar i olika storlekar.** Layouten anpassar sig till mobil, surfplatta och dator.

Inspelningen stannar i webbläsaren och sparas inte i databasen. I en barnprofil registreras uttalsövningen när meningsljudet spelats klart. Inspelningen används för att barnet ska kunna lyssna på sig själv. Bygg en mening återanvänder de korta meningarna och ljudfilerna från uttalsträningen. Den nya övningen fungerar också i demon, men resultat från Bygg en mening sparas ännu inte i profilloggen. Belöningarna för färdiga byggomgångar och placeringarna i dammen sparas däremot separat. För barnprofiler väljer servern omgångens meningar och kontrollerar alla svar innan en belöning kan sparas. Samma omgång ger bara en belöning. Gäster och Pages-demon kontrollerar meningarna lokalt.

---

## Inloggning och behörighet

1. En vuxen skapar ett konto med e-post och lösenord.
2. Vid inloggning får webbläsaren en sessionscookie som servern använder för att känna igen kontot.
3. En separat föräldrakod låser upp inställningarna. Servern kontrollerar att barnprofilen tillhör det inloggade vuxenkontot.

Lösenord skyddas med scrypt och ett eget salt. Sessionscookien använder `HttpOnly` och `SameSite=Lax`. Servern begränsar upprepade inloggningsförsök och kontrollerar vilken adress som skickar anrop som ändrar uppgifter. [Läs mer om konton och API i backendens README](backend/README.md).

---

## Teknik

| Gränssnitt | Server | Databas och publicering |
| --- | --- | --- |
| React, TypeScript och CSS | Node.js, Express och REST API | PostgreSQL, GitHub Actions och GitHub Pages |
| Vite för utveckling och bygge | `pg` för databasanslutningen | GitHub Pages visar den statiska demon |

---

## Skärmbilder

### Startsidan

![Startsidan med tre grodor och val för uttalsträning, lästräning och ordspel](docs/screenshots/startsida.png)

### Uttalsträning på dator

![Uttalsträning på dator med tydlig instruktion, tryckbara ord, mikrofon och uppspelning av den egna inspelningen](docs/screenshots/uttalstraning-desktop.png)

### Lästräning på medium

![Lästräning på medium med en längre berättelse, ljudknappar, en fråga, tre svarsalternativ samt poäng och hjärtan](docs/screenshots/lastraning-medium-desktop.png)

### Ordspel på mobil

![Ordspelets Lyssna och hitta bilden på mobil med grodan på näckrosblad, ljudknapp, tre bildval samt poäng och hjärtan](docs/screenshots/ordspel-mobil.png)

### Övningslogg i föräldravyn

![Övningslogg för en fiktiv profil med tre övningar, datum och antal försök](docs/screenshots/ovningslogg.png)

Loggbilden visar exempeldata för den fiktiva profilen Sam.

---

## 🛠 Kör projektet lokalt

För den fulla appen behöver du Node.js 24, npm och PostgreSQL. Kör kommandona från projektets rot efter att du har klonat repot.

### 1. Installera beroenden

```bash
npm --prefix frontend ci
npm --prefix backend ci
```

### 2. Ställ in databasen

Skapa en ny PostgreSQL-databas som heter `sprakpaddan`. Skapa `backend/.env` med dina lokala uppgifter. Byt ut användarnamnet och lösenordet så att de matchar din PostgreSQL-installation.

```dotenv
PGHOST=localhost
PGPORT=5432
PGDATABASE=sprakpaddan
PGUSER=postgres
PGPASSWORD=ditt_lokala_lösenord
```

Kör [`schema.sql`](backend/db/schema.sql) och sedan [`seed.sql`](backend/db/seed.sql) i den nya databasen. Det går att göra i pgAdmin eller med `psql`.

```bash
psql -h localhost -p 5432 -U postgres -d sprakpaddan -v ON_ERROR_STOP=1 -f backend/db/schema.sql -f backend/db/seed.sql
```

Lägg sedan till tabeller och övningar för resten av appen.

```bash
npm --prefix backend run db:accounts
npm --prefix backend run db:children
npm --prefix backend run db:progress
npm --prefix backend run db:pond
npm --prefix backend run db:training
npm --prefix backend run db:reading
npm --prefix backend run db:wordgame
npm --prefix backend run db:reading-levels
```

### 3. Starta backend och frontend

Starta servern i en terminal. API:t körs på `http://localhost:3001`.

```bash
npm --prefix backend run dev
```

Starta sedan gränssnittet i en andra terminal och öppna [localhost:5173](http://localhost:5173).

```bash
npm --prefix frontend run dev
```

### Kör bara demon lokalt

Installera frontendens beroenden och starta sedan demoversionen. Öppna [localhost:5173/Sprakpaddan/](http://localhost:5173/Sprakpaddan/).

```bash
npm --prefix frontend run dev -- --mode demo
```

---

## Tester

```bash
npm --prefix frontend test
npm --prefix frontend run lint
npm --prefix frontend run build
npm --prefix backend test
```

Backendtesterna behöver PostgreSQL och en användare med rätt att skapa tillfälliga testscheman.

---

## Ljud, ikoner och illustrationer

- Uppläsning med [ElevenLabs](https://elevenlabs.io/).
- Ljudeffekter från [Pixabay](https://pixabay.com/sound-effects/).
- Ikoner från [Iconazo](https://iconazo.com/).
- Illustrationer skapade med [Google Gemini](https://gemini.google.com/).
- Licenstexter för [Pixelify Sans och inställningsikonen](frontend/public/licenses/).

---

## Författare

[Elisa Brenet](https://github.com/elisabrenet) – examensarbete i frontendutveckling, FEU25VT
