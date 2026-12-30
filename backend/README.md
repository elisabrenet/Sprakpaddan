# Lokal backend

Kör kommandona i backend-mappen. Databasanslutningen hämtas från den lokala
`.env`-filen, som inte ska läggas i Git.

## Databas

Vid en ny installation körs först `db/schema.sql` och sedan `db/seed.sql` i
PostgreSQL. Skapa därefter kontotabellerna med:

```powershell
npm run db:accounts
npm run db:children
npm run db:progress
npm run db:pond
npm run db:training
npm run db:reading
npm run db:wordgame
npm run db:reading-levels
```

Kommandot kan även köras i den befintliga databasen. Det tar inte bort övningar
eller befintliga konton. `db/accounts.sql` innehåller tabellerna för vuxenkonton
och sessioner.
`db/children.sql` innehåller barnprofiler med smeknamn, avatar och koppling till
vuxenkontot. `db/progress.sql` innehåller registrerade övningstillfällen.
`db/training.sql` innehåller ljudurval per profil. `db/reading.sql` och
`db/seed-reading.sql` lägger till läsfrågor, svar och försök. `db/wordgame.sql` och
`db/seed-wordgame.sql` lägger till 17 bildfrågor och deras svar. Installationskommandona kan köras
igen utan att befintliga data tas bort.

## Start och test

```powershell
npm run dev
```

```powershell
npm test
```

Testerna behöver PostgreSQL och rättighet att skapa ett separat testschema.
De använder slumpade `auth_test_`-, `reading_test_`- och `wordgame_test_`-scheman som tas bort efter testet.

## Kontofunktion

| Anrop | Funktion |
| --- | --- |
| POST /api/auth/register | Skapa vuxenkonto och logga in |
| POST /api/auth/login | Logga in |
| GET /api/auth/me | Hämta inloggat konto, annars user: null |
| POST /api/auth/logout | Återkalla session och logga ut |
| GET /api/children | Hämta egna barnprofiler och tillgängliga avatarer |
| POST /api/children | Skapa en egen barnprofil |
| PATCH /api/children/:id | Ändra smeknamn och avatar på en egen profil |
| POST /api/children/:id/completions | Registrera en övad uttalsmening |
| GET /api/children/:id/pond | Hämta profilens belöningar och damm |
| POST /api/children/:id/pond/rounds | Starta en servervald omgång i Bygg en mening |
| POST /api/children/:id/pond/rounds/:runId/answers | Kontrollera ordkortens ordning och registrera rätt svar |
| POST /api/children/:id/pond/rewards | Hämta en belöning för en avslutad byggomgång |
| POST /api/children/:id/pond/layout | Spara dammens femton rutor, med mitten reserverad för grodan |
| GET /api/children/:id/completions | Hämta totalsiffror och de tio senaste övningstillfällena |
| GET /api/children/:id/training | Hämta profilens träningsval och alla kategorier |
| PUT /api/children/:id/training | Ersätt profilens träningsval |
| GET /api/children/:id/exercises | Hämta uttalsövningar med profilens ljudurval och valfritt category-filter |
| GET /api/reading-exercises | Hämta läsfrågor för gästläget |
| POST /api/reading-exercises/:exerciseId/answers | Kontrollera gästens svar utan att spara |
| GET /api/children/:id/reading-exercises | Hämta läsfrågor med profilens ljudurval |
| POST /api/children/:id/reading-exercises/:exerciseId/answers | Kontrollera och registrera profilens svar |
| GET /api/wordgame-exercises | Hämta bildfrågor för gästläget |
| POST /api/wordgame-exercises/:exerciseId/answers | Kontrollera gästens bildord utan lagring |
| GET /api/children/:id/wordgame-exercises | Hämta bildfrågor med profilens ljudurval |
| POST /api/children/:id/wordgame-exercises/:exerciseId/answers | Kontrollera och registrera profilens bildord |

Registrering och inloggning tar JSON med `email` och `password`. Lösenordet ska
vara 8–128 tecken. E-postadressen normaliseras till små bokstäver. Lösenordet
hashas med Node.js scrypt och ett eget slumpat salt per konto. Sessionen gäller
i sju dagar och sparas som en hash i PostgreSQL. Webbläsaren får en HttpOnly-cookie,
inte en token i localStorage.

POST-anrop kräver Origin från frontend. Lokalt tillåts localhost:5173 och
127.0.0.1:5173. Ange `APP_ORIGIN` för en annan frontendadress. Vid produktion måste
`NODE_ENV=production` och `APP_ORIGIN=https://din-adress` anges, och appen ska köras
över HTTPS eftersom sessionscookien då får Secure-flaggan. API och frontend
förutsätts ligga på samma webbursprung, som med Vites proxy lokalt.

API-anrop begränsas per IP-adress innan JSON tolkas och innan databasen används. Gränserna finns i `rate-limit.js` och använder `express-rate-limit`:

- Högst 300 API-anrop per minut totalt.
- Högst 60 skrivande anrop per minut, gemensamt för POST, PUT, PATCH och DELETE. GET, HEAD och OPTIONS räknas bara mot totalgränsen.
- Registrering har dessutom gränsen 10 försök per 15 minuter, inloggning 20, upplåsning av föräldrapanelen 10 och start av byggomgångar 30.

Vid spärr svarar servern med status 429, ett JSON-fel och `Retry-After` som anger väntetiden i sekunder. Svaret får inte cachelagras. Ljud och bilder ligger utanför `/api` och räknas inte. Samma IP-kvot gäller över alla API-vägar och kan inte nollställas genom att byta cookie. Lösenordsberäkningar begränsas också i antal.

Räknarna ligger i minnet per serverprocess och nollställs vid omstart. Vid drift med flera serverinstanser behövs en gemensam lagring, exempelvis Redis. Klienter som delar IP-adress delar också kvoten. Express litar inte på klientens egna proxyheaders. Vid drift bakom en reverse proxy måste `trust proxy` anpassas till den faktiska, betrodda proxyn och backend skyddas mot direkt åtkomst; sätt inte värdet till `true` utan att kontrollera nätverket. Större nätverksangrepp behöver även skydd hos driftleverantören.

Se [paketets dokumentation](https://express-rate-limit.mintlify.app/reference/configuration) för minneslagring, IPv6 och proxyinställningar.

### Säkerhetsheaders

`security-headers.js` använder Helmet och monteras före anropsskydd, JSON-tolkning och API-rutter. Headers finns därmed även på fel och spärrade anrop. Inställningarna omfattar bland annat `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` och policyer för resurser från andra webbursprung. `X-Powered-By` tas bort.

CSP tillåter egna skript och resurser samt `blob:` för lokalt inspelat ljud. Inramning med iframe och objektinbäddningar blockeras. Helmet behåller tillåtelsen för inline-stilar eftersom React använder sådana för bland annat grodans position. `Permissions-Policy` begränsar mikrofonen till samma webbursprung och stänger av kamera och platsåtkomst. Webbläsarens vanliga godkännande för mikrofonen krävs fortfarande.

HSTS och `upgrade-insecure-requests` används endast när `NODE_ENV=production`. HSTS gäller ett år, utan `includeSubDomains` eller `preload`. Produktionsmiljön måste ha fungerande HTTPS. Lokal utveckling med HTTP får ingen tvingande HTTPS-policy.

Detta gäller svar som skickas från Express-servern. CSP och andra dokumentpolicyer på ett API-svar sätter inte automatiskt policyn för frontendens HTML. När frontend serveras separat, exempelvis av Vite, GitHub Pages eller en reverse proxy, behöver dess dokumentheaders konfigureras där. Serverändringen publicerar eller ändrar inte Pages-demon.

Se [Helmets dokumentation](https://helmet.js.org/) för standardheaders och deras inställningar.


Barnprofiler tar JSON med `nickname` (1–30 tecken) och `avatar` (en kod från
avatarlistan). Vuxenkontot hämtas alltid från sessionen. En annan förälders profiler
visas inte och kan inte ändras. Samma smeknamn kan användas av olika vuxenkonton,
men inte två gånger under samma konto.

En vald profil visas på startsidan under den aktuella sidvisningen. Profilerna
sparas i databasen; det aktiva profilvalet finns än så länge bara i Reacts tillstånd.
Utloggning rensar valet. E-postverifiering och lösenordsåterställning är ännu
inte implementerade.

När hela meningsljudet spelats färdigt sparas automatiskt ett övningstillfälle
för vald barnprofil. Ordljud och avbruten uppspelning sparar inget. Upprepad
uppspelning medan samma mening visas räknas bara en gång. Sparknappen har tagits bort.
Det innebär ingen bedömning av uttalet. POST tar `exerciseId` och `requestId`
(UUID v4). Klienten behåller samma requestId när ett misslyckat försök skickas
igen. Kombinationen av profil och requestId är unik i databasen, så ett omskick
räknas inte dubbelt. Ett nytt medvetet övningstillfälle använder en ny nyckel.
Servern kontrollerar session, profilägare och att övningen är en uttalsövning.

Visa framsteg på en barnprofil visar antal övningstillfällen, antal olika övningar
och högst tio senaste registreringar med tidpunkt. Uppgifterna sparas i PostgreSQL.

Välj träningsljud öppnar profilens ljudurval i föräldravyn. PUT tar `allCategories`
(boolean) och `categoryCodes` (en lista med kategorikoder). Alla ljud är standard
och omfattar även kategorier som läggs till senare. Vid eget urval krävs minst en
giltig kategori. Hela urvalet ersätts i en transaktion. Endast profilens vuxenkonto
kan läsa och ändra inställningarna eller hämta profilens övningslista.

Barnets ljudknappar visar valt urval. Blandat innehåller meningar från dessa
kategorier utan dubbletter när samma mening har flera kategorier. En begäran om
en kategori utanför urvalet ger en tom lista. Gästläget visar allt innehåll.

## Lästräning

Den första versionen innehåller nio läsfrågor på nivå 1, med tre alternativ per
fråga och befintliga ljudfiler som stöd. GET lämnar inga facitfält. Backend
kontrollerar `choiceId` mot frågan. Ett fel svar ger möjlighet att försöka igen.

För vald barnprofil skickas även `runId` (ett lästillfälle) och `requestId`
(ett svarsförsök), båda UUID v4. Samma requestId återanvänds efter nätverksfel.
Svar och antal försök sparas i reading_answers. Vid första rätta svaret sparas
en genomförd läsövning i exercise_completions med reading_attempts. Senare
omskick eller svar på samma slutförda lästillfälle skapar ingen ny registrering.
Ett nytt lästillfälle använder ett nytt runId. Gäster får återkoppling utan
lagring. Förälderns historik skiljer läsning från självrapporterad uttalsträning.

## Ordspel

De 17 bildfrågorna använder utsnitt ur `frontend/public/img/ordspel1.png`.
Varje bild har tre svenska ord att välja mellan. Rätt svar ger 100 poäng,
låser alternativen och visar Nästa. Fel svar kostar ett av fyra liv.
När liven tar slut visas en knapp för att börja om.

`choice-exercises.js` delar svarskontroll, transaktion och skydd mot dubbla
registreringar mellan läsning och ordspel. Ordspelets separata tabeller heter
wordgame_questions, wordgame_choices och wordgame_answers. Samma JSON-fält
choiceId, runId och requestId används som i lästräningen. Rätt svar sparar
wordgame_attempts i exercise_completions. Historiken visar Ordspel och antal försök.
Gäster kan spela utan lagring. Barnprofilens ljudurval filtrerar bildorden;
en kategori utan bildord ger en tom lista med ett meddelande i gränssnittet.

Tekniska referenser:
- https://nodejs.org/api/crypto.html#cryptoscryptpassword-salt-keylen-options-callback
- https://expressjs.com/en/5x/api/response/#res.cookie


## Läsnivå per barnprofil

Föräldrapanelens Välj läsnivå sparar en av två läsnivåer i child_reading_preferences.
GET /api/children/:id/reading-settings hämtar difficulty (standard 1).
PUT på samma adress tar { "difficulty": 1 } eller { "difficulty": 2 }.
Båda kräver session och profilägarskap. Nivån påverkar bara läsövningslistan;
profilens ljudurval används samtidigt. Gäster får nivå 1.

npm run db:reading-levels förbereder båda läsnivåerna och kan köras igen utan
dubbletter. Nivå 1 har 18 texter med en fråga var. Nivå 2 (medium) har 12
berättelser med tre frågor var. db/seed-reading-questions.sql lägger till de två
extra frågorna per berättelse. Uppgraderingen behåller övnings-id:n, befintliga
svarsalternativ och sparad historik.

API:t returnerar den ursprungliga frågan som question/choices och de två övriga
i additionalQuestions. Gränssnittet slumpar en fråga när berättelsen öppnas och
behåller samma fråga och svarsalternativ under nya försök.

Frågetexterna finns i `db/seed-reading-questions.sql`. Ljudfilernas kopplingar
finns i [readingQuestionAudio.json](../frontend/src/data/readingQuestionAudio.json),
där alla 24 nya frågeljud är kopplade.
Efter en databasuppdatering exporteras demon från backend med
node --env-file=.env scripts/export-pages-demo.js.

## Barnets profilval

Frontendens separata profilväljare använder befintliga GET /api/children och dess
sessionskontroll. Efter inloggning väljer barnet sin avatar under Vem vill träna?.
Välj profil och Byt profil på startsidan öppnar samma vy. Nyregistrerade vuxna
kan lägga till profiler i föräldrapanelen.
Vald profil lagras fortfarande bara i Reacts tillstånd under sidvisningen.

## Individuella ordljud i uttalsträningen

Ordljud finns i frontend/public/audio/words. I frontend-mappen körs
npm run audio:words för att uppdatera src/data/wordAudio.json. Detta sker också
automatiskt före npm run dev, npm run build och npm test. Om nya filer läggs till
medan utvecklingsservern körs kan förteckningen uppdateras med det manuella kommandot.
Vanliga filnamn ska motsvara ordet med små bokstäver, till exempel räv.mp3.
Cykeln är uttryckligen kopplat till cykeln1.mp3 i generatorn.
Ord utan matchande fil visas som vanlig text. Hela meningar och enskilda ord
använder samma ljudspelare så att ljuden inte överlappar. Frontendens npm test
kontrollerar ordmatchning, skiljetecken och filkopplingar.

## Föräldrakod

Kör npm run db:accounts för parent_panel_codes och parent_panel_grants.
GET /api/parent-panel anger om kod är vald. POST /api/parent-panel/unlock tar
{ code } för upplåsning eller { setup: true, code } för första kodvalet.
Återställning av en befintlig kod kräver även password med vuxenkontots lösenord.
Båda kodvyerna har Logga ut via kontots vanliga utloggning.
Koden är 4–64 tecken och lagras som scrypt-hash.
Försök begränsas till tio per IP och femton minuter. Svaret innehåller en token.
Skicka token i X-Parent-Unlock vid administration av profiler, träningsval,
läsnivå och historik. POST /api/parent-panel/lock med samma header återkallar token.
Token binds till vuxensessionen och löper ut efter högst en timme. Frontend
behåller den bara medan panelen visas och låser vid återbesök. Barnets profilval,
övningslistor och registrering av resultat kräver inte upplåst föräldrapanel.
Testerna använder även panel_test_-scheman som rensas efter körning.

## Grodans damm

Kör `npm run db:pond` efter att barnprofiltabellen har skapats. Kommandot skapar eller uppgraderar `pond_rewards`, `child_ponds` och `sentence_builder_rounds` och kan köras igen. Gamla dammar med nio rutor får en ny rad ovanför och nedanför sina befintliga rutor, så att sakerna behåller sin placering runt grodan. Belöningar, profiler och övningsresultat bevaras.

För barnprofiler skapas en omgång i Bygg en mening med `POST /api/children/:id/pond/rounds`. Servern väljer upp till fem unika meningar med ljud från profilens träningsurval och sparar dem med ett eget `runId`. Klienten skickar varje svar till `POST /api/children/:id/pond/rounds/:runId/answers` med `{ exerciseId, selected }`, där `selected` innehåller ordkortens index. Servern använder samma ordhantering som frontend, kontrollerar svaret och kräver att meningarna klaras i ordning. Ett omskickat rätt svar räknas inte igen. Omgången gäller i 24 timmar; utgångna omgångar rensas när profilen startar en ny.

Först när alla meningar har godkänts kan `POST /api/children/:id/pond/rewards` med `{ runId }` ge en sak. Okända, utgångna och ofärdiga omgångar avvisas. Servern ger en av sex sorter: näckrosblad, blomma, sten, vass, svamp eller fjäril. En sort som ännu saknas i samlingen prioriteras; när alla finns används sorternas turordning igen. Samma omgång ger samma belöning vid upprepade eller samtidiga anrop. Redan sparade belöningar och placeringar bevaras. Serverkontrollen verifierar inskickade svar, inte att en människa har lyssnat eller lärt sig meningen.

Kör `npm run db:pond` även vid uppdatering från den tidigare versionen. Ingen tabell eller befintlig samling töms. Den gemensamma ordhanteringen finns i `shared/sentenceWords.js`; behåll katalogen `shared` tillsammans med frontend och backend vid driftsättning.

Varje profil har en egen samling. Dammens layout sparas som en lista med femton rutor, där plats 8 (index 7) är reserverad för grodan. Fjorton rutor kan användas för föremål. Servern kontrollerar att placerade saker finns i samlingen. Placeringar och belöningar uppdateras i transaktioner med låsning av den ägda profilen. Dammen kräver en giltig session och rätt profilägare, men ingen upplåst föräldrapanel. När en profil tas bort raderas dess damm och belöningar med den.

I vanliga appen visas dammen först när en inloggad användare har valt en barnprofil. Gäster kan öva, men får inga dammbelöningar. Endast Pages-demon använder localStorage för dammen; den samlingen förs inte över till en profil och försvinner om webbplatsens lagrade data rensas. Tidigare sparade gästdammar används inte längre och tilldelas inte automatiskt någon barnprofil. Samlingar och placeringar töms inte när övningsomgången avslutas. Äldre lokala dammar med nio rutor läses in med samma placeringar runt grodan och får det större formatet vid nästa sparning.

En placerad sak kan väljas och flyttas direkt till en ny ruta. Om målrutan redan har en sak byter de två sakerna plats. Den valda saken kan även tas tillbaka till samlingen. Målen att samla alla sex sorter och genomföra tio byggomgångar räknas från sparade belöningar; de förloras inte när en sak tas tillbaka.

Prototypens grafik finns i `frontend/src/components/Pond.tsx`, i objektet `decorations`. Komponenten `Decoration` visar samma grafik i belöningsrutan, samlingen och dammen. Grafiken kan senare ersättas med egna bilder.
