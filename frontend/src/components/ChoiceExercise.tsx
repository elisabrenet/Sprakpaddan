import { useEffect, useRef, useState } from 'react'
import ListenButton from './ListenButton'


const modes = {
    reading: {
        api: 'reading-exercises', next: 'Nästa mening',
        loading: 'Hämtar läsövningar…', loadError: 'Läsövningarna kunde inte hämtas.',
        empty: 'Det finns inga läsövningar för det här ljudurvalet ännu.',
    },
    wordgame: {
        api: 'wordgame-exercises', next: 'Nästa',
        loading: 'Hämtar ordspelet…', loadError: 'Ordspelet kunde inte hämtas.',
        empty: 'Det finns inga bildord för det här ljudurvalet ännu. Välj fler träningsljud i föräldravyn eller prova utan profil.',
    },
}

type ChoiceItem = {
    id: number
    difficulty: number
    text?: string
    audio?: string | null
    image?: string
    question: string
    choices: { id: number; text: string }[]
}
export type ChoiceExerciseProps = {
    mode: 'reading' | 'wordgame'
    childId: number | null
    onReturnToStart: () => void
    onProfileUnavailable: () => void
}
type ChoiceQuestionProps = {
    mode: 'reading' | 'wordgame'
    exercise: ChoiceItem
    childId: number | null
    onNext: () => void
    onBusyChange: (busy: boolean) => void
    onProfileUnavailable: () => void
}

function ChoiceQuestion({ mode, exercise, childId, onNext, onBusyChange, onProfileUnavailable }: ChoiceQuestionProps) {
    const labels = modes[mode]
    const [imageError, setImageError] = useState(false)
    const [imageLoaded, setImageLoaded] = useState(false)
    const audioRef = useRef<HTMLAudioElement>(null)
    const nextButton = useRef<HTMLButtonElement>(null)
    const runId = useRef<string | null>(null)
    const pendingAnswer = useRef<{ choiceId: number; requestId: string } | null>(null)
    const [busy, setBusy] = useState(false)
    const [correct, setCorrect] = useState(false)
    const [selectedChoice, setSelectedChoice] = useState<number | null>(null)
    const [answerResults, setAnswerResults] = useState<Record<number, boolean>>({})
    const [error, setError] = useState('')
    const [audioError, setAudioError] = useState('')

    useEffect(() => {
        const audio = audioRef.current
        return () => { audio?.pause() }
    }, [])

    useEffect(() => {
        if (correct) nextButton.current?.focus()
    }, [correct])

    async function playSentence() {
        const audio = audioRef.current
        if (!audio) return
        setAudioError('')
        audio.currentTime = 0
        try {
            await audio.play()
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') return
            setAudioError('Ljudet kunde inte spelas upp. Försök igen.')
        }
    }

    function stopPlayback() {
        const audio = audioRef.current
        if (!audio) return
        audio.pause()
        audio.currentTime = 0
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
            const base = childId === null ? `/api/${labels.api}` : `/api/children/${childId}/${labels.api}`
            const response = await fetch(`${base}/${exercise.id}/answers`, {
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
                setError(data.error ?? 'Svaret kunde inte kontrolleras. Försök igen.')
                return
            }
            setSelectedChoice(data.choiceId)
            setCorrect(data.correct)
            setAnswerResults((results) => ({ ...results, [data.choiceId]: data.correct }))
            if (!data.correct) pendingAnswer.current = null
        } catch {
            setError('Svaret kunde inte kontrolleras. Klicka på svaret för att försöka igen.')
        } finally {
            setBusy(false)
            onBusyChange(false)
        }
    }

    return (
        <>
        <section className={mode === 'wordgame' ? 'wordgame-card' : undefined}>
            {mode === 'wordgame' ? (
                <>
                    <h2>Vad är detta?</h2>
                    <div className="wordgame-picture">
                        <img src={exercise.image} alt="Bilden som du ska para ihop med ett ord"
                            onLoad={() => setImageLoaded(true)} onError={() => setImageError(true)} />
                    </div>
                    {imageError && <p role="alert">Bilden kunde inte laddas. Gå tillbaka och öppna ordspelet igen.</p>}
                </>
            ) : (
                <div className="sentence-with-audio">
                    <p className="reading-sentence">{exercise.text}</p>
                    {exercise.audio && <ListenButton onClick={playSentence} onStop={stopPlayback} />}
                </div>
            )}
            {mode === 'reading' && exercise.audio && <>
            <audio ref={audioRef} src={exercise.audio ?? undefined} preload="none"
                onError={() => setAudioError('Ljudfilen kunde inte laddas.')} />
            {audioError && <p role="alert">{audioError}</p>}
            </>}
            <fieldset className={mode === 'wordgame' ? 'wordgame-answers' : 'reading-question'}
                aria-label={mode === 'wordgame' ? 'Vad är detta?' : undefined}
                disabled={busy || correct || (mode === 'wordgame' && (!imageLoaded || imageError))}>
                {mode === 'reading' && <legend>{exercise.question}</legend>}
                <div className="reading-choices">
                    {exercise.choices.map((choice) => (
                        <button key={choice.id} type="button"
                            className={`reading-choice${selectedChoice === choice.id ? ' reading-choice-selected' : ''}${correct && selectedChoice === choice.id ? ' reading-choice-correct' : ''}`}
                            aria-pressed={selectedChoice === choice.id} onClick={() => answer(choice.id)}>
                            {choice.text}
                            {answerResults[choice.id] !== undefined && (
                                <svg className={`answer-icon ${answerResults[choice.id] ? 'answer-icon-correct' : 'answer-icon-wrong'}`}
                                    viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                                    strokeLinecap="round" strokeLinejoin="round" role="img"
                                    aria-label={answerResults[choice.id] ? 'Rätt svar' : 'Fel svar'}>
                                    {answerResults[choice.id] ? mode === 'reading' ? (
                                        <path d="m5 12 4 4L19 6" />
                                    ) : (
                                        <path d="M7 10v11H3V10h4Zm0 0 5-7a2 2 0 0 1 3 2l-1 5h5a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7" />
                                    ) : <path d="m6 6 12 12M18 6 6 18" />}
                                </svg>
                            )}
                        </button>
                    ))}
                </div>
            </fieldset>
            {error && <p role="alert">{error}</p>}
            {correct && (
                <button ref={nextButton} type="button" className="exercise-button" onClick={() => {
                    audioRef.current?.pause()
                    onNext()
                }}>{labels.next}</button>
            )}
        </section>
        {childId === null && (
            <aside className="pronunciation-progress-info">
                Logga in för att spara dina framsteg!
            </aside>
        )}
        </>
    )
}

function ChoiceExercise({ mode, childId, onReturnToStart, onProfileUnavailable }: ChoiceExerciseProps) {
    const labels = modes[mode]
    const [exercises, setExercises] = useState<ChoiceItem[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [retry, setRetry] = useState(0)
    const [index, setIndex] = useState(0)
    const [busy, setBusy] = useState(false)
    const exercise = exercises[index % exercises.length]

    useEffect(() => {
        const controller = new AbortController()
        async function loadReading() {
            try {
                const url = childId === null ? `/api/${labels.api}` : `/api/children/${childId}/${labels.api}`
                const response = await fetch(url, { signal: controller.signal, cache: 'no-store' })
                if (response.status === 401 || response.status === 404) {
                    if (!controller.signal.aborted) onProfileUnavailable()
                    return
                }
                if (!response.ok) throw new Error()
                const data: ChoiceItem[] = await response.json()
                if (!controller.signal.aborted) setExercises(data)
            } catch {
                if (!controller.signal.aborted) setError(labels.loadError)
            } finally {
                if (!controller.signal.aborted) setLoading(false)
            }
        }
        loadReading()
        return () => controller.abort()
    }, [childId, onProfileUnavailable, retry, labels.api, labels.loadError])

    return (
        <>
            <button type="button" className="exercise-button" onClick={onReturnToStart} disabled={busy}>
                Tillbaka till startsidan
            </button>
            {loading ? <p role="status">{labels.loading}</p> : error ? (
                <section>
                    <p role="alert">{error}</p>
                    <button type="button" className="exercise-button" onClick={() => {
                        setError('')
                        setLoading(true)
                        setRetry((value) => value + 1)
                    }}>Försök igen</button>
                </section>
            ) : exercise ? (
                <ChoiceQuestion key={`${exercise.id}-${index}`} mode={mode} exercise={exercise} childId={childId}
                    onNext={() => setIndex((current) => current + 1)} onBusyChange={setBusy}
                    onProfileUnavailable={onProfileUnavailable} />
            ) : <section><p role="status">{labels.empty}</p></section>}
        </>
    )
}

export default ChoiceExercise
