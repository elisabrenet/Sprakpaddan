import { useEffect, useRef, useState, type RefObject } from 'react'
import ListenButton from './ListenButton'
import SentenceWords from './SentenceWords'
import HomeReturnButton from './HomeReturnButton'
import ExerciseHeading from './ExerciseHeading'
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

const wordgameImage = '/img/ordspel1.png'
const wordgameImageBounds = [
    '40 61 176 176', '258 61 176 176', '475 61 176 176', '694 61 176 176', '911 61 176 176', '1129 61 176 176',
    '40 290 176 176', '258 290 176 176', '475 290 176 176', '694 290 176 176', '911 290 176 176', '1129 290 176 176',
    '146 518 176 176', '365 518 176 176', '583 518 176 176', '802 518 176 176', '1021 518 176 176',
]

const maxLives = 4
const initialRoundProgress = { score: 0, lives: maxLives }
type RoundProgress = typeof initialRoundProgress

function RoundStatus({ score, lives }: RoundProgress) {
    const { choice: text } = useTranslations()
    return (
        <div className="reading-finish-actions exercise-game-status" role="status">
            <strong>{text.score.replace('{score}', String(score))}</strong>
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
}
type ChoiceExerciseProps = {
    mode: ChoiceMode
    childId: number | null
    onReturnToStart: () => void
    onProfileUnavailable: () => void
}
type ChoiceQuestionProps = {
    mode: ChoiceMode
    exercise: ChoiceItem
    apiUrl: string
    feedbackRef: RefObject<HTMLAudioElement | null>
    isLastReadingQuestion: boolean
    roundProgress: RoundProgress
    onAnswer: (correct: boolean) => void
    onNext: () => void
    onBusyChange: (busy: boolean) => void
    onProfileUnavailable: () => void
}

function ChoiceQuestion({
    mode, exercise, apiUrl, feedbackRef, isLastReadingQuestion, roundProgress, onAnswer,
    onNext, onBusyChange, onProfileUnavailable,
}: ChoiceQuestionProps) {
    const { buttons, choice: text, feedback } = useTranslations()
    const questionAudio = mode === 'reading'
        ? (readingQuestionAudio as Record<string, string>)[exercise.question] : undefined
    const imageSlot = exercise.image?.startsWith(wordgameImage + '#') ? Number(exercise.image.split('#')[1]) : 0
    const imageBounds = wordgameImageBounds[imageSlot - 1]
    const [imageError, setImageError] = useState(false)
    const [imageLoaded, setImageLoaded] = useState(false)
    const audioRef = useRef<HTMLAudioElement>(null)
    const [choices] = useState(() => shuffle(exercise.choices))
    const nextButton = useRef<HTMLButtonElement>(null)
    const runId = useRef<string | null>(null)
    const pendingAnswer = useRef<{ choiceId: number; requestId: string } | null>(null)
    const [busy, setBusy] = useState(false)
    const [correct, setCorrect] = useState(false)
    const [selectedChoice, setSelectedChoice] = useState<number | null>(null)
    const [answerResults, setAnswerResults] = useState<Record<number, boolean>>({})
    const [error, setError] = useState<FeedbackState>('')
    const [audioError, setAudioError] = useState<FeedbackState>('')

    useEffect(() => {
        const audio = audioRef.current
        return () => audio?.pause()
    }, [])

    useEffect(() => {
        if (correct) nextButton.current?.focus()
    }, [correct])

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
        feedback.volume = 0.3
        feedback.src = publicAsset(isCorrect ? '/audio/ratt.mp3' : '/audio/fel.mp3')
        feedback.currentTime = 0
        // Visuell återkoppling fungerar även om ljudet inte kan spelas.
        void feedback.play().catch(() => {})
    }

    async function answer(choiceId: number) {
        if (busy || correct) return
        setBusy(true)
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
            playFeedback(data.correct)
            onAnswer(data.correct)
            if (data.correct && isLastReadingQuestion) {
                onNext()
                return
            }
            setSelectedChoice(data.choiceId)
            setCorrect(data.correct)
            setAnswerResults((results) => ({ ...results, [data.choiceId]: data.correct }))
            if (!data.correct) pendingAnswer.current = null
        } catch {
            setError('answerRetry')
        } finally {
            setBusy(false)
            onBusyChange(false)
        }
    }

    return (
        <div className="exercise-card-layout">
            <section className={`pronunciation-card ${mode === 'wordgame' ? 'wordgame-card' : 'reading-card'}`}>
                <RoundStatus {...roundProgress} />
                {mode === 'wordgame' ? (
                    <>
                        <h2>{text.identifyImage}</h2>
                        <div className="wordgame-picture">
                            {imageBounds ? (
                                <svg viewBox={imageBounds} role="img" aria-label={text.imageDescription}>
                                    <image href={publicAsset(wordgameImage)} width="1344" height="756"
                                        onLoad={() => setImageLoaded(true)} onError={() => setImageError(true)} />
                                </svg>
                            ) : (
                                <img src={exercise.image ? publicAsset(exercise.image) : undefined} alt={text.imageDescription}
                                    onLoad={() => setImageLoaded(true)} onError={() => setImageError(true)} />
                            )}
                        </div>
                        {imageError && <p role="alert">{text.imageError}</p>}
                    </>
                ) : (
                    <div className="sentence-with-audio">
                        <p className="reading-sentence"><SentenceWords text={exercise.text ?? ''}
                            onPlay={(path) => void playAudio(path)} /></p>
                        {exercise.audio && <ListenButton onClick={() => void playAudio(exercise.audio!)} onStop={stopPlayback} />}
                    </div>
                )}
                {mode === 'reading' && <>
                <audio ref={audioRef} src={exercise.audio ? publicAsset(exercise.audio) : undefined} preload="none"
                    onError={() => setAudioError('audioLoad')} />
                {audioError && <p role="alert">{feedback[audioError]}</p>}
                </>}
                <fieldset className={mode === 'wordgame' ? 'wordgame-answers' : 'reading-question'}
                    aria-label={mode === 'wordgame' ? text.identifyImage : undefined}
                    disabled={busy || correct || (mode === 'wordgame' && (!imageLoaded || imageError))}>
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
                    <div className="reading-choices">
                        {choices.map((choice) => (
                            <button key={choice.id} type="button"
                                className={`reading-choice${selectedChoice === choice.id ? ' reading-choice-selected' : ''}`}
                                aria-pressed={selectedChoice === choice.id} onClick={() => answer(choice.id)}>
                                <span lang="sv">{choice.text}</span>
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
                {error && <p role="alert">{feedback[error]}</p>}
            </section>
            {correct && (
                <button ref={nextButton} type="button" className="exercise-button choice-next-button" onClick={() => {
                    audioRef.current?.pause()
                    feedbackRef.current?.pause()
                    onNext()
                }}>{mode === 'reading' ? buttons.nextSentence : buttons.next}</button>
            )}
        </div>
    )
}

function ChoiceExercise({ mode, childId, onReturnToStart, onProfileUnavailable }: ChoiceExerciseProps) {
    const { buttons, choice: text, feedback, home, readingLevel } = useTranslations()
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
    const [roundProgress, setRoundProgress] = useState(initialRoundProgress)
    const gameOver = roundProgress.lives === 0
    const round = mode === 'reading' ? exercises.slice(0, roundSize ?? 0) : exercises
    const finished = mode === 'reading' && round.length > 0 && index >= round.length
    const exercise = round[mode === 'reading' ? index : index % round.length]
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
        setRoundProgress(({ score, lives }) => correct
            ? { score: score + 100, lives }
            : { score, lives: Math.max(0, lives - 1) })
    }

    function restartRound() {
        feedbackRef.current?.pause()
        setRoundProgress(initialRoundProgress)
        setExercises(shuffle(exercises))
        setIndex(0)
    }

    function nextExercise() {
        if (mode === 'wordgame' && (index + 1) % exercises.length === 0) {
            setExercises(shuffle(exercises))
        }
        setIndex((current) => current + 1)
    }

    return (
        <>
            <audio ref={feedbackRef} preload="none" />
            <HomeReturnButton onClick={onReturnToStart} disabled={busy} />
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
                <ChoiceQuestion key={`${exercise.id}-${index}`} mode={mode} exercise={exercise} apiUrl={apiUrl}
                    feedbackRef={feedbackRef} isLastReadingQuestion={mode === 'reading' && index === round.length - 1}
                    roundProgress={roundProgress} onAnswer={recordAnswer}
                    onNext={nextExercise} onBusyChange={setBusy}
                    onProfileUnavailable={onProfileUnavailable} />
            ) : <section className="pronunciation-card exercise-status-card"><p role="status">{mode === 'reading' ? text.readingEmpty : text.wordGameEmpty}</p></section>}
        </>
    )
}

export default ChoiceExercise
