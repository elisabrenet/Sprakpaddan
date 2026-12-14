BEGIN;

INSERT INTO sound_categories (code, name)
VALUES
    ('r', 'R-ljud'),
    ('sj', 'SJ-ljud'),
    ('tj', 'TJ-ljud'),
    ('ng', 'NG-ljud'),
    ('rn', 'RN-ljud'),
    ('rd', 'RD-ljud'),
    ('rt', 'RT-ljud'),
    ('rs', 'RS-ljud'),
    ('rl', 'RL-ljud')
ON CONFLICT (code) DO NOTHING;

-- Samla meningar, ljudfiler och kategorier på ett ställe under importen.
CREATE TEMP TABLE seed_pronunciation_exercises (
    text TEXT PRIMARY KEY,
    audio_path TEXT,
    category_codes TEXT[] NOT NULL
) ON COMMIT DROP;

INSERT INTO seed_pronunciation_exercises (text, audio_path, category_codes)
VALUES
    ('Vi såg en räv.', '/audio/visågenräv2.mp3', ARRAY['r']),
    ('Vi såg en hare.', '/audio/visågenhare.mp3', ARRAY['r']),
    ('Musen satt i en bur.', '/audio/musensattienbur.mp3', ARRAY['r']),
    ('Den röda bilen står på gatan.', '/audio/rödabilenstårpågatan.mp3', ARRAY['r']),

    ('Vi badar i sjön.', '/audio/Vibadarisjön.mp3', ARRAY['sj']),
    ('Jag har sju pennor.', '/audio/jagharsjupennor.mp3', ARRAY['sj']),
    ('Min skjorta är blå.', '/audio/minskjortaärblå.mp3', ARRAY['sj', 'rt']),
    ('En stjärna lyser på himlen.', '/audio/stjärnalyserhimlen.mp3', ARRAY['sj', 'rn']),

    ('Min kjol är gul.', '/audio/minkjolärgul.mp3', ARRAY['tj']),
    ('Jag vill köpa en bok.', '/audio/jagvillköpaenbok.mp3', ARRAY['tj']),
    ('Vi äter köttbullar till middag.', '/audio/viäterköttbullartillmiddag.mp3', ARRAY['tj']),
    ('Det finns tjugo böcker i lådan.', '/audio/Detfinnstjugoböckerilådan.mp3', ARRAY['tj']),

    ('Min säng är mjuk.', '/audio/minsängärmjuk.mp3', ARRAY['ng']),
    ('Vi sjunger en sång.', '/audio/visjungerensång.mp3', ARRAY['ng', 'sj']),
    ('En ring ligger i lådan.', '/audio/enringliggerilådan.mp3', ARRAY['ng', 'r']),
    ('Vägen är lång.', '/audio/vägenärlång.mp3', ARRAY['ng']),
    ('Vi gungar på en gunga.', '/audio/vigungarpåengunga.mp3', ARRAY['ng']),

    ('Ett barn leker ute.', '/audio/ettbarnlekerute.mp3', ARRAY['rn']),
    ('Vi såg en örn på himlen.', '/audio/örnpåhimlen.mp3', ARRAY['rn']),
    ('Cykeln står i hörnet.', '/audio/cykelnstårihörnet.mp3', ARRAY['rn']),
    ('Vi byggde ett torn av klossar.', '/audio/vibyggdeetttornmedklossar.mp3', ARRAY['rn']),
    ('En björn sover i skogen.', '/audio/enbjörnsoveriskogen.mp3', ARRAY['rn']),

    ('Glaset står på bordet.', '/audio/glasetstårpåbordet .mp3', ARRAY['rd']),
    ('Vi lägger jord i krukan.', '/audio/viläggerjordikrukan.mp3', ARRAY['rd']),
    ('Vi leker på gården.', '/audio/vilekerpågården.mp3', ARRAY['rd']),
    ('Kan du läsa detta ord?', '/audio/kanduläsadettaord.mp3', ARRAY['rd']),

    ('Katten är svart.', '/audio/kattenärsvart.mp3', ARRAY['rt']),
    ('Vi äter tårta i dag.', '/audio/viätertårtaidag.mp3', ARRAY['rt']),
    ('Vi gick bort till lekplatsen.', '/audio/vigickborttilllekplatsen.mp3', ARRAY['rt']),
    ('Vi ska starta spelet.', '/audio/viskastartaspelet.mp3', ARRAY['rt']),
    ('Jag har ärtor på tallriken.', '/audio/jagharärtorpåtallriken.mp3', ARRAY['rt']),

    ('Min borste ligger i badrummet.', '/audio/minborsteliggeribadrum.mp3', ARRAY['rs']),
    ('Vi målar ett kors på kartan.', '/audio/vimålarettkors.mp3', ARRAY['rs']),
    ('Vattnet rinner i en fors.', '/audio/vattnetrinnerienfors.mp3', ARRAY['rs']),
    ('Vi åker hem i mars.', '/audio/viåkerhemimars.mp3', ARRAY['rs']),

    ('Jag hittade en pärla.', '/audio/jaghittadeenpärla.mp3', ARRAY['rl']),
    ('Det är farligt att gå på tunn is.', '/audio/detärfarligtattgå.mp3', ARRAY['rl']),
    ('Min vän är ärlig.', '/audio/minvänärärlig.mp3', ARRAY['rl']),
    ('Vi hade en härlig dag.', '/audio/vihadeenhärligdag.mp3', ARRAY['rl']),

    ('Jag tog en selfie med mobilen.', '/audio/jagtogenselfiemedmobilen.mp3', ARRAY[]::TEXT[]);

-- Behåll övningens id och koppla den nya texten till den nya inspelningen.
UPDATE exercises
SET text = 'Jag tog en selfie med mobilen.', audio_path = '/audio/jagtogenselfiemedmobilen.mp3'
WHERE text = 'Jag tog ett kort med mobilen.'
  AND exercise_type = 'pronunciation';

UPDATE exercises
SET audio_path = '/audio/jagtogenselfiemedmobilen.mp3'
WHERE text = 'Jag tog en selfie med mobilen.'
  AND exercise_type = 'pronunciation'
  AND (audio_path IS NULL OR audio_path = '/audio/jagtogettkortmedmobilen.mp3');

INSERT INTO exercises (
    text,
    exercise_type,
    difficulty,
    audio_path
)
SELECT
    seed.text,
    'pronunciation',
    1,
    seed.audio_path
FROM seed_pronunciation_exercises AS seed
WHERE NOT EXISTS (
    SELECT 1
    FROM exercises
    WHERE exercises.text = seed.text
      AND exercises.exercise_type = 'pronunciation'
);

UPDATE exercises
SET audio_path = '/audio/visågenräv2.mp3'
WHERE text = 'Vi såg en räv.'
  AND exercise_type = 'pronunciation'
  AND audio_path = '/audio/visågenräv1.mp3';

UPDATE exercises
SET audio_path = '/audio/jagvillköpaenbok.mp3'
WHERE text = 'Jag vill köpa en bok.'
  AND exercise_type = 'pronunciation'
  AND audio_path = '/audio/köpaenkjol.mp3';

UPDATE exercises
SET audio_path = '/audio/kanduläsadettaord.mp3'
WHERE text = 'Kan du läsa detta ord?'
  AND exercise_type = 'pronunciation'
  AND (audio_path IS NULL OR audio_path IN ('/audio/kanduläsa.mp3', '/audio/kanduläsadettaord2.mp3'));

INSERT INTO exercise_sound_categories (
    exercise_id,
    sound_category_id
)
SELECT exercises.id, sound_categories.id
FROM seed_pronunciation_exercises AS seed
JOIN exercises ON exercises.text = seed.text
    AND exercises.exercise_type = 'pronunciation'
JOIN sound_categories ON sound_categories.code = ANY(seed.category_codes)
ON CONFLICT DO NOTHING;

-- Selfie-meningen innehåller inte längre RT-ljudet i kort.
DELETE FROM exercise_sound_categories esc
USING exercises e, sound_categories sc
WHERE esc.exercise_id = e.id
  AND esc.sound_category_id = sc.id
  AND e.text = 'Jag tog en selfie med mobilen.'
  AND e.exercise_type = 'pronunciation'
  AND sc.code = 'rt';

COMMIT;
