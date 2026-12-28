BEGIN;

CREATE TEMP TABLE seed_reading_questions (
    audio_path TEXT NOT NULL,
    question_number SMALLINT NOT NULL,
    question TEXT NOT NULL,
    choices TEXT[] NOT NULL,
    correct_position INTEGER NOT NULL,
    PRIMARY KEY (audio_path, question_number)
) ON COMMIT DROP;

INSERT INTO seed_reading_questions VALUES
('/audio/lasning-niva2-raven.mp3', 2, 'Vart går barnet?', ARRAY['Till skolan', 'Till sjön', 'Till affären'], 2),
('/audio/lasning-niva2-raven.mp3', 3, 'Vilket djur ser barnet vid vattnet?', ARRAY['En räv', 'En katt', 'En hund'], 1),
('/audio/lasning-niva2-ringen.mp3', 2, 'Var hittar Maja ringen?', ARRAY['På stolen', 'I fickan', 'Under sängen'], 3),
('/audio/lasning-niva2-ringen.mp3', 3, 'Vad hämtar Maja till ringen och pärlan?', ARRAY['En liten ask', 'En stor väska', 'En skål'], 1),
('/audio/lasning-niva2-kjolen.mp3', 2, 'Vad ser Sara genom fönstret?', ARRAY['En fågel', 'En stjärna', 'En ballong'], 2),
('/audio/lasning-niva2-kjolen.mp3', 3, 'Vart går Sara sedan?', ARRAY['Till skolan', 'In i köket', 'Ut på gården'], 3),
('/audio/lasning-roboten-niva2.mp3', 2, 'Hur många armar har roboten?', ARRAY['Tre', 'Två', 'Fyra'], 1),
('/audio/lasning-roboten-niva2.mp3', 3, 'Var sätter Rami teckningen?', ARRAY['I lådan', 'På väggen', 'Under bordet'], 2),
('/audio/lasning-skidorna-niva2.mp3', 2, 'Vad gör vi när vi kommer ner?', ARRAY['Spelar boll', 'Äter middag', 'Stannar och vilar'], 3),
('/audio/lasning-skidorna-niva2.mp3', 3, 'Hur tar vi oss upp igen?', ARRAY['Med liften', 'Med bussen', 'Med båten'], 1),
('/audio/lasning-middagen-niva2.mp3', 2, 'Vad får vi till köttbullarna?', ARRAY['Ris och fisk', 'Potatis och sås', 'Bröd och ost'], 2),
('/audio/lasning-middagen-niva2.mp3', 3, 'Vad gör vi efter maten?', ARRAY['Tittar på film', 'Går till skolan', 'Hjälps åt att duka av'], 3),
('/audio/lasning-bollen-niva2.mp3', 2, 'Hur bär hunden tillbaka bollen?', ARRAY['I munnen', 'På ryggen', 'Med svansen'], 1),
('/audio/lasning-bollen-niva2.mp3', 3, 'Var leker vi med hunden?', ARRAY['På stranden', 'På gräset', 'I skogen'], 2),
('/audio/lasning-ornen-niva2.mp3', 2, 'Var flyger örnen?', ARRAY['Under bron', 'Över havet', 'Över skogen'], 3),
('/audio/lasning-ornen-niva2.mp3', 3, 'Vad har örnen för vingar?', ARRAY['Stora vingar', 'Små vingar', 'Inga vingar'], 1),
('/audio/lasning-frona-niva2.mp3', 2, 'Vad vattnar Maja fröna med?', ARRAY['En flaska', 'En liten kanna', 'En hink'], 2),
('/audio/lasning-frona-niva2.mp3', 3, 'Var får krukan stå?', ARRAY['Under sängen', 'I badrummet', 'I fönstret'], 3),
('/audio/lasning-filmen-niva2.mp3', 2, 'Vad köper vi innan filmen?', ARRAY['Popcorn', 'Glass', 'Godis'], 1),
('/audio/lasning-filmen-niva2.mp3', 3, 'Vad väntar vi på innan filmen börjar?', ARRAY['Att solen ska gå upp', 'Att lamporna ska släckas', 'Att maten ska bli klar'], 2),
('/audio/lasning-fotbollen-niva2.mp3', 2, 'Vilket lag möter vi?', ARRAY['En grupp lärare', 'Ett lag med bara vuxna', 'Ett lag från en annan skola'], 3),
('/audio/lasning-fotbollen-niva2.mp3', 3, 'Vad äter vi efter matchen?', ARRAY['Frukt', 'Soppa', 'Popcorn'], 1),
('/audio/lasning-badet-niva2.mp3', 2, 'Hur är vattnet i sjön?', ARRAY['Kallt', 'Varmt', 'Isigt'], 2),
('/audio/lasning-badet-niva2.mp3', 3, 'Vad äter vi efter badet?', ARRAY['Pannkakor', 'Glass', 'Smörgåsar'], 3);

INSERT INTO reading_questions (exercise_id, question_number, question)
SELECT e.id, s.question_number, s.question
FROM seed_reading_questions s
JOIN exercises e ON e.audio_path = s.audio_path AND e.exercise_type = 'reading' AND e.difficulty = 2
ON CONFLICT (exercise_id, question_number) DO NOTHING;

INSERT INTO reading_choices (exercise_id, question_number, position, text, is_correct)
SELECT e.id, s.question_number, p.position, s.choices[p.position], p.position = s.correct_position
FROM seed_reading_questions s
JOIN exercises e ON e.audio_path = s.audio_path AND e.exercise_type = 'reading' AND e.difficulty = 2
CROSS JOIN generate_series(1, 3) AS p(position)
ON CONFLICT (exercise_id, question_number, position) DO NOTHING;

COMMIT;
