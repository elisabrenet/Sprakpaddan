import { useEffect, useRef, useState, type RefObject } from 'react'
import ListenButton from './ListenButton'
import SentenceWords from './SentenceWords'
import HomeReturnButton from './HomeReturnButton'
import ExerciseNavigation from './ExerciseNavigation'
import ExerciseHeading from './ExerciseHeading'
import { WordGameIcon, WordGameMascot, WordGameOptions, WordGamePicture, WordGameProgress } from './WordGameControls'
import { getWordGameCard, matchesWordGameTheme, pictureChoices, type WordGameCard, type WordGameMode, type WordGameTheme } from '../data/wordGame'
import readingQuestionAudio from '../data/readingQuestionAudio.json'
import { fetchExercise, isDemo, publicAsset } from '../demo'
import { shuffle } from '../utils/shuffle'
import { apiFeedback, useTranslations, type FeedbackState } from '../i18n'

const modes = {
    reading: {
        api: 'reading-exercises',
        loadError: 'readingLoad',
    },
    wordgame: {
        api: 'wordgame-exercises',
        loadError: 'wordGameLoad',
    },
} as const

const maxLives = 4
const wordGameRoundSize = 5
const initialRoundProgress = { score: 0, lives: maxLives }
type RoundProgress = typeof initialRoundProgress

function RoundStatus({ score, lives }: RoundProgress) {
    const { choice: text } = useTranslations()
    const [scoreLabel, scoreSuffix] = text.score.split('{score}')
    return (
        <div className="reading-finish-actions exercise-game-status" role="status">
            <strong>{scoreLabel}<span>{score}</span>{scoreSuffix}</strong>
            <span role="img" aria-label={text.lives.replace('{lives}', String(lives)).replace('{max}', String(maxLives))}>
                {Array.from({ length: maxLives }, (_, index) => (
                    <img key={index} width={25} height={25} alt=""
                        src={publicAsset(index < lives ? '/img/fire-red.png' : '/img/dead.png')} />
                ))}
            </span>
        </div>
    )
}

type ChoiceMode = keyof typeof modes

type ChoiceItem = {
    id: number
    difficulty: number
    text?: string
    audio?: string | null
    image?: string
    question: string
    choices: { id: number; text: string }[]
    additionalQuestions?: Pick<ChoiceItem, 'question' | 'choices'>[]
}
type ChoiceExerciseProps = {
    mode: ChoiceMode
    onReturnToActivities?: () => void
    childId: number | null
    onReturnToStart: () => void
    onProfileUnavailable: () => void
}
type ChoiceOption = ChoiceItem['choices'][number] & { card?: WordGameCard }
type QuestionGame = { mode: WordGameMode; theme: WordGameTheme; index: number; total: number }

type ChoiceQuestionProps = {
    game?: QuestionGame
    mode: ChoiceMode
    exercise: ChoiceItem
    apiUrl: string
    busy: boolean
    feedbackRef: RefObject<HTMLAudioElement | null>
    isLastReadingQuestion: boolean
    roundProgress: RoundProgress
    onAnswer: (correct: boolean) => void
    onNext: () => void
    onBusyChange: (busy: boolean) => void
    onProfileUnavailable: () => void
}

function ChoiceQuestion({
    mode, exercise: item, game, apiUrl, busy, feedbackRef, isLastReadingQuestion, roundProgress, onAnswer,
    onNext, onBusyChange, onProfileUnavailable,
}: ChoiceQuestionProps) {
    const { buttons, choice: text, feedback, wordGame } = useTranslations()
    // Välj en fråga per berättelse och behåll den under alla försök.
    const [exercise] = useState(() => {
        const questions = [item, ...(item.additionalQuestions ?? [])]
        const selected = questions[Math.floor(Math.random() * questions.length)]
        return { ...item, ...selected }
    })
    const questionAudio = mode === 'reading'
        ? (readingQuestionAudio as Record<string, string>)[exercise.question] : undefined
    const wordCard = getWordGameCard(exercise.image)
    const picturePrompt = game?.mode === 'pictures' ? wordCard : undefined
    const pictureAudio = picturePrompt?.audio
    const [promptHeard, setPromptHeard] = useState(false)
    const [hintOpen, setHintOpen] = useState(false)
    const [imageError, setImageError] = useState(false)
    const [imageLoaded, setImageLoaded] = useState(false)
    const audioRef = useRef<HTMLAudioElement>(null)
    const [choices] = useState<ChoiceOption[]>(() => picturePrompt && game
        ? pictureChoices(picturePrompt, game.theme).map((card) => ({ id: card.id, text: card.word, card }))
        : shuffle(exercise.choices))
    const nextButton = useRef<HTMLButtonElement>(null)
    const isLastWordGameQuestion = game !== undefined && game.index === game.total - 1
    const runId = useRef<string | null>(null)
    const pendingAnswer = useRef<{ choiceId: number; requestId: string } | null>(null)
    const [selectedChoice, setSelectedChoice] = useState<number | null>(null)
    const [answerResults, setAnswerResults] = useState<Record<number, boolean>>({})
    const correct = Object.values(answerResults).includes(true)
    const [error, setError] = useState<FeedbackState>('')
    const [audioError, setAudioError] = useState<FeedbackState>('')

    useEffect(() => {
        const audio = audioRef.current
        return () => {
            audio?.pause()
        }
    }, [])

    useEffect(() => {
        if (!correct) return
        if (mode === 'reading') {
            nextButton.current?.focus()
            return
        }
        const timer = window.setTimeout(onNext, 500)
        return () => window.clearTimeout(timer)
    }, [correct, mode, onNext])

    async function playAudio(source: string) {
        const audio = audioRef.current
        if (!audio) return
        setAudioError('')
        feedbackRef.current?.pause()
        audio.pause()
        audio.src = publicAsset(source)
        audio.currentTime = 0
        try {
            await audio.play()
            if (picturePrompt) setPromptHeard(true)
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') return
            setAudioError('audioPlay')
        }
    }

    function stopPlayback() {
        feedbackRef.current?.pause()
        const audio = audioRef.current
        if (!audio) return
        audio.pause()
        audio.currentTime = 0
    }

    function playFeedback(isCorrect: boolean) {
        audioRef.current?.pause()
        const feedback = feedbackRef.current
        if (!feedback) return
        feedback.pause()
        feedback.volume = 0.1
        feedback.src = publicAsset(isCorrect ? '/audio/ratt.mp3' : '/audio/fel.mp3')
        feedback.currentTime = 0
        // Visuell återkoppling fungerar även om ljudet inte kan spelas.
        void feedback.play().catch(() => {})
    }

    function applyAnswer(choiceId: number, isCorrect: boolean) {
        playFeedback(isCorrect)
        onAnswer(isCorrect)
        if (isCorrect && (isLastReadingQuestion || isLastWordGameQuestion)) {
            onNext()
            return
        }
        setSelectedChoice(choiceId)
        setAnswerResults((results) => ({ ...results, [choiceId]: isCorrect }))
        if (!isCorrect) pendingAnswer.current = null
    }

    async function answer(choiceId: number) {
        if (busy || correct) return
        if (picturePrompt) {
            applyAnswer(choiceId, choiceId === picturePrompt.id)
            return
        }
        onBusyChange(true)
        setSelectedChoice(choiceId)
        setError('')
        try {
            runId.current ??= crypto.randomUUID()
            if (pendingAnswer.current?.choiceId !== choiceId) {
                pendingAnswer.current = { choiceId, requestId: crypto.randomUUID() }
            }
            const response = await fetchExercise(`${apiUrl}/${exercise.id}/answers`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...pendingAnswer.current, runId: runId.current }),
                signal: AbortSignal.timeout(15000),
            })
            if (response.status === 401 || response.status === 404) {
                onProfileUnavailable()
                return
            }
            const data: { correct: boolean; saved: boolean; choiceId: number; error?: string } = await response.json()
            if (!response.ok) {
                setError(apiFeedback(data.error, 'answerCheck'))
                return
            }
            applyAnswer(data.choiceId, data.correct)
        } catch {
            setError('answerRetry')
        } finally {
            onBusyChange(false)
        }
    }

    return (
        <div className="exercise-card-layout">
            {game && <WordGameProgress completed={game.index + Number(correct)} total={game.total} />}
            <section className={`pronunciation-card ${mode === 'wordgame' ? `wordgame-card${picturePrompt ? ' wordgame-listening' : ''}` : 'reading-card'}`}>
                <RoundStatus {...roundProgress} />
                {mode === 'wordgame' ? (
                    <div className="wordgame-task">
                        <div className="wordgame-prompt">
                            <h2>{picturePrompt ? wordGame.pickPicture : text.identifyImage}</h2>
                            {pictureAudio && (
                                <button type="button" className="exercise-button wordgame-listen"
                                    onClick={() => void playAudio(pictureAudio)}>
                                    <WordGameIcon type="listen" />{wordGame.listen}
                                </button>
                            )}
                        </div>
                        {!picturePrompt && (
                            <div className="wordgame-picture">
                                {wordCard ? (
                                    <WordGamePicture card={wordCard} label={text.imageDescription}
                                        onLoad={() => setImageLoaded(true)} onError={() => setImageError(true)} />
                                ) : (
                                    <img src={exercise.image ? publicAsset(exercise.image) : undefined} alt={text.imageDescription}
                                        onLoad={() => setImageLoaded(true)} onError={() => setImageError(true)} />
                                )}
                            </div>
                        )}
                        {imageError && <p role="alert">{text.imageError}</p>}
                    </div>
                ) : (
                    <div className="sentence-with-audio">
                        <p className="reading-sentence"><SentenceWords text={exercise.text ?? ''}
                            onPlay={(path) => void playAudio(path)} /></p>
                        {exercise.audio && <ListenButton onClick={() => void playAudio(exercise.audio!)} onStop={stopPlayback} />}
                    </div>
                )}
                {(mode === 'reading' || picturePrompt) && (
                    <audio ref={audioRef} src={exercise.audio ? publicAsset(exercise.audio) : undefined} preload="none"
                        onError={() => setAudioError('audioLoad')} />
                )}
                {audioError && <p role="alert">{feedback[audioError]}</p>}
                <fieldset className={mode === 'wordgame' ? 'wordgame-answers' : 'reading-question'}
                    aria-label={mode === 'wordgame' ? (picturePrompt ? wordGame.pickPicture : text.identifyImage) : undefined}
                    disabled={busy || correct || (mode === 'wordgame' && (!imageLoaded || imageError))
                        || (!!picturePrompt && !promptHeard)}>
                    {mode === 'reading' && <legend>{questionAudio ? (
                        <button type="button" className="reading-question-audio"
                            onClick={() => void playAudio(questionAudio)}
                            aria-label={buttons.listenQuestion.replace('{question}', () => exercise.question)}>
                            {exercise.question}
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="m11 5-6 4H2v6h3l6 4V5Z" />
                                <path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
                            </svg>
                        </button>
                    ) : exercise.question}</legend>}
                    <div className={picturePrompt ? "reading-choices wordgame-picture-choices" : "reading-choices"}>
                        {choices.map((choice) => (
                            <button key={choice.id} type="button"
                                className={`reading-choice${selectedChoice === choice.id ? ' reading-choice-selected' : ''}`}
                                data-answer={game && answerResults[choice.id] !== undefined
                                    ? (answerResults[choice.id] ? 'correct' : 'wrong') : undefined}
                                aria-pressed={selectedChoice === choice.id} onClick={() => answer(choice.id)}>
                                {choice.card ? (
                                    <>
                                        <span className="visually-hidden" lang="sv">{choice.text}</span>
                                        <WordGamePicture card={choice.card}
                                            onLoad={() => setImageLoaded(true)} onError={() => setImageError(true)} />
                                    </>
                                ) : <span lang="sv">{choice.text}</span>}
                                {answerResults[choice.id] !== undefined && (
                                    <svg className={`answer-icon ${answerResults[choice.id] ? 'answer-icon-correct' : 'answer-icon-wrong'}`}
                                        viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                                        strokeLinecap="round" strokeLinejoin="round" role="img"
                                        aria-label={answerResults[choice.id] ? text.correct : text.incorrect}>
                                        {answerResults[choice.id] ? (
                                            <path d="m5 12 4 4L19 6" />
                                        ) : <path d="m6 6 12 12M18 6 6 18" />}
                                    </svg>
                                )}
                            </button>
                        ))}
                    </div>
                </fieldset>
                {wordCard && !correct && Object.values(answerResults).includes(false) && (
                    hintOpen ? (
                        <div className="wordgame-hint-row">
                            <WordGameMascot className="wordgame-hint-mascot" variant="speech" />
                            <p className="wordgame-hint" role="status">{wordGame.hints[wordCard.word]}</p>
                        </div>
                    ) : (
                        <button type="button" className="account-mode-button wordgame-hint-button"
                            onClick={() => setHintOpen(true)}><WordGameIcon type="hint" />{wordGame.hint}</button>
                    )
                )}
                {error && <p role="alert">{feedback[error]}</p>}
            </section>
            {correct && mode === 'reading' && (
                <button ref={nextButton} type="button" className="exercise-button choice-next-button" onClick={() => {
                    audioRef.current?.pause()
                    feedbackRef.current?.pause()
                    onNext()
                }}>{buttons.nextSentence}</button>
            )}
        </div>
    )
}

function ChoiceExercise({ mode, childId, onReturnToStart, onProfileUnavailable, onReturnToActivities }: ChoiceExerciseProps) {
    const { buttons, choice: text, feedback, home, readingLevel, sentenceBuilder, wordGame } = useTranslations()
    const { api, loadError } = modes[mode]
    const apiUrl = childId === null ? `/api/${api}` : `/api/children/${childId}/${api}`
    const [demoReadingLevel, setDemoReadingLevel] = useState<1 | 2 | null>(null)
    const choosingLevel = isDemo && mode === 'reading' && demoReadingLevel === null
    const exerciseListUrl = demoReadingLevel === 2 ? apiUrl + '?level=2' : apiUrl
    const [exercises, setExercises] = useState<ChoiceItem[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<FeedbackState>('')
    const [retry, setRetry] = useState(0)
    const [index, setIndex] = useState(0)
    const [busy, setBusy] = useState(false)
    const [roundSize, setRoundSize] = useState<number | null>(null)
    const [gameMode, setGameMode] = useState<WordGameMode>('words')
    const [theme, setTheme] = useState<WordGameTheme>('all')
    const [gameRound, setGameRound] = useState<ChoiceItem[] | null>(null)
    const [difficult, setDifficult] = useState<ChoiceItem[]>([])
    const difficultWords = difficult.flatMap((item) => {
        const card = getWordGameCard(item.image)
        return card ? [card.word] : []
    })
    const [roundProgress, setRoundProgress] = useState(initialRoundProgress)
    const gameOver = roundProgress.lives === 0
    const round = mode === 'reading' ? exercises.slice(0, roundSize ?? 0) : gameRound ?? []
    const finished = round.length > 0 && index >= round.length
    const exercise = round[index]
    const available = mode === 'wordgame' ? exercises.filter((item) => {
        const card = getWordGameCard(item.image)
        return matchesWordGameTheme(card, theme) && (gameMode === 'words' || !!card?.audio)
    }) : []
    const finishHeading = useRef<HTMLHeadingElement>(null)
    const feedbackRef = useRef<HTMLAudioElement>(null)

    useEffect(() => {
        const feedback = feedbackRef.current
        return () => feedback?.pause()
    }, [])

    useEffect(() => {
        window.scrollTo(0, 0)
        if (finished || gameOver) finishHeading.current?.focus()
    }, [mode, index, finished, gameOver])

    useEffect(() => {
        if (choosingLevel) return
        const controller = new AbortController()
        async function loadExercises() {
            try {
                const response = await fetchExercise(exerciseListUrl, { signal: controller.signal, cache: 'no-store' })
                if (response.status === 401 || response.status === 404) {
                    if (!controller.signal.aborted) onProfileUnavailable()
                    return
                }
                if (!response.ok) throw new Error()
                const data: ChoiceItem[] = await response.json()
                if (!controller.signal.aborted) setExercises(shuffle(data))
            } catch {
                if (!controller.signal.aborted) setError(loadError)
            } finally {
                if (!controller.signal.aborted) setLoading(false)
            }
        }
        loadExercises()
        return () => controller.abort()
    }, [choosingLevel, exerciseListUrl, onProfileUnavailable, retry, loadError])

    function selectDemoReadingLevel(level: 1 | 2) {
        setLoading(true)
        setDemoReadingLevel(level)
    }

    function startRound(count: number) {
        setRoundSize(count)
        restartRound()
    }

    function recordAnswer(correct: boolean) {
        if (!correct && gameRound && exercise) {
            setDifficult((words) => words.includes(exercise) ? words : [...words, exercise])
        }
        setRoundProgress(({ score, lives }) => correct
            ? { score: score + 100, lives }
            : { score, lives: Math.max(0, lives - 1) })
    }

    function resetRound() {
        feedbackRef.current?.pause()
        setRoundProgress(initialRoundProgress)
        setIndex(0)
    }

    function restartRound() {
        resetRound()
        setExercises(shuffle(exercises))
    }

    function startWordGame(items: ChoiceItem[]) {
        resetRound()
        setDifficult([])
        setGameRound(shuffle(items).slice(0, wordGameRoundSize))
    }

    function nextExercise() {
        setIndex((current) => current + 1)
    }

    return (
        <>
            <audio ref={feedbackRef} preload="none" />
            {onReturnToActivities ? (
                <ExerciseNavigation onBack={onReturnToActivities} backLabel={sentenceBuilder.changeActivity}
                    onReturnHome={onReturnToStart} disabled={busy} />
            ) : <HomeReturnButton onClick={onReturnToStart} disabled={busy} />}
            <ExerciseHeading title={mode === 'reading' ? home.reading : home.wordGame} />
            {choosingLevel ? (
                <section className="pronunciation-card exercise-status-card" aria-labelledby="demo-reading-level-title">
                    <h2 id="demo-reading-level-title">{readingLevel.choose}</h2>
                    <div className="reading-finish-actions">
                        <button type="button" className="exercise-button"
                            onClick={() => selectDemoReadingLevel(1)}>{readingLevel.levelOne}</button>
                        <button type="button" className="exercise-button"
                            onClick={() => selectDemoReadingLevel(2)}>{readingLevel.levelTwo}</button>
                    </div>
                </section>
            ) : loading ? <p role="status">{mode === 'reading' ? text.readingLoading : text.wordGameLoading}</p> : error ? (
                <section className="pronunciation-card exercise-status-card">
                    <p role="alert">{feedback[error]}</p>
                    <button type="button" className="exercise-button" onClick={() => {
                        setError('')
                        setLoading(true)
                        setRetry((value) => value + 1)
                    }}>{buttons.retry}</button>
                </section>
            ) : mode === 'reading' && exercises.length > 0 && roundSize === null ? (
                <section className="pronunciation-card exercise-status-card" aria-labelledby="reading-count-title">
                    <h2 id="reading-count-title">{text.roundSize}</h2>
                    <div className="reading-finish-actions">
                        {[5, 10, 30].filter((count) => count < exercises.length).map((count) => (
                            <button key={count} type="button" className="exercise-button"
                                onClick={() => startRound(count)}>{count}</button>
                        ))}
                        <button type="button" className="exercise-button"
                            onClick={() => startRound(exercises.length)}>{buttons.allExercises}</button>
                    </div>
                </section>
            ) : mode === 'wordgame' && exercises.length > 0 && gameRound === null ? (
                <WordGameOptions game={gameMode} theme={theme} count={Math.min(available.length, wordGameRoundSize)}
                    onGameChange={setGameMode} onThemeChange={setTheme} onStart={() => startWordGame(available)} />
            ) : gameRound && (gameOver || finished) ? (
                <section className="pronunciation-card exercise-status-card wordgame-panel wordgame-result" aria-labelledby="wordgame-result-title">
                    <header className="wordgame-banner">
                        <h2 ref={finishHeading} id="wordgame-result-title" tabIndex={-1}>
                            {gameOver ? text.gameOver : wordGame.completed}
                        </h2>
                        <WordGameMascot className="wordgame-banner-mascot" />
                    </header>
                    <RoundStatus {...roundProgress} />
                    <WordGameProgress completed={index} total={gameRound.length} />
                    {difficultWords.length > 0 && (
                        <div className="wordgame-review">
                            <h3>{wordGame.hardWords}</h3>
                            <ul lang="sv" role="list">
                                {difficultWords.map((word) => <li key={word}>{word}</li>)}
                            </ul>
                        </div>
                    )}
                    <div className="reading-finish-actions">
                        {difficult.length > 0 && (
                            <button type="button" className="exercise-button"
                                onClick={() => startWordGame(difficult)}>{wordGame.review}</button>
                        )}
                        {gameOver && (
                            <button type="button" className="exercise-button"
                                onClick={() => startWordGame(gameRound)}>{buttons.tryAgain}</button>
                        )}
                        <button type="button" className="exercise-button wordgame-secondary" onClick={() => {
                            resetRound()
                            setGameRound(null)
                        }}>{wordGame.newMission}</button>
                    </div>
                </section>
            ) : gameOver ? (
                <section className="pronunciation-card exercise-status-card" aria-labelledby="game-over-title">
                    <RoundStatus {...roundProgress} />
                    <h2 ref={finishHeading} id="game-over-title" tabIndex={-1}>{text.gameOver}</h2>
                    <button type="button" className="exercise-button" onClick={restartRound}>{buttons.tryAgain}</button>
                </section>
            ) : finished ? (
                <section className="pronunciation-card exercise-status-card" aria-labelledby="reading-finished-title">
                    <h2 ref={finishHeading} id="reading-finished-title" tabIndex={-1}>{text.finished}</h2>
                    <RoundStatus {...roundProgress} />
                    <div className="reading-finish-actions">
                        <button type="button" className="exercise-button" onClick={() => {
                            feedbackRef.current?.pause()
                            setDemoReadingLevel(null)
                            setRoundSize(null)
                            setIndex(0)
                        }}>{buttons.playAgain}</button>
                        <button type="button" className="exercise-button" onClick={onReturnToStart}>{buttons.returnHome}</button>
                    </div>
                </section>
            ) : exercise ? (
                <ChoiceQuestion key={`${exercise.id}-${index}`} mode={mode} exercise={exercise} apiUrl={apiUrl} busy={busy}
                    game={gameRound ? { mode: gameMode, theme, index, total: gameRound.length } : undefined}
                    feedbackRef={feedbackRef} isLastReadingQuestion={mode === 'reading' && index === round.length - 1}
                    roundProgress={roundProgress} onAnswer={recordAnswer}
                    onNext={nextExercise} onBusyChange={setBusy}
                    onProfileUnavailable={onProfileUnavailable} />
            ) : <section className="pronunciation-card exercise-status-card"><p role="status">{mode === 'reading' ? text.readingEmpty : text.wordGameEmpty}</p></section>}
        </>
    )
}

export default ChoiceExercise
