import { useEffect, useRef, useState } from 'react'
import ExerciseNavigation from './ExerciseNavigation'
import ExerciseHeading from './ExerciseHeading'
import ListenButton from './ListenButton'
import { PondReward } from './Pond'
import { fetchExercise, isDemo, publicAsset } from '../demo'
import { useTranslations } from '../i18n'
import { shuffle } from '../utils/shuffle'
import { findWordAudio, sentenceWordList, matchesSentenceOrder } from '../utils/sentenceWords'
import wordAudio from '../data/wordAudio.json'

type Exercise = { id: number; text: string; audio: string | null }
type Props = {
    onReturnToActivities: () => void
    onOpenPond: () => void
    childId: number | null
    onReturnToStart: () => void
    onProfileUnavailable: () => void
}

function SentenceQuestion({ exercise, isLast, onNext, onCheck }: {
    exercise: Exercise
    isLast: boolean
    onNext: () => void
    onCheck?: (exerciseId: number, selected: number[]) => Promise<boolean | null>
}) {
    const { sentenceBuilder: text, buttons, feedback } = useTranslations()
    const words = sentenceWordList(exercise.text)
    const [bank] = useState(() => {
        const order = shuffle(words.map((_, index) => index))
        return matchesSentenceOrder(words, order) ? [...order.slice(1), order[0]] : order
    })
    const [selected, setSelected] = useState<number[]>([])
    const [result, setResult] = useState<'correct' | 'incorrect' | null>(null)
    const [audioError, setAudioError] = useState(false)
    const [checking, setChecking] = useState(false)
    const [checkError, setCheckError] = useState(false)
    const audioRef = useRef<HTMLAudioElement>(null)
    const nextButton = useRef<HTMLButtonElement>(null)
    const correct = result === 'correct'
    const answerLocked = correct || checking

    useEffect(() => {
        const audio = audioRef.current
        return () => audio?.pause()
    }, [])

    useEffect(() => {
        if (correct) nextButton.current?.focus()
    }, [correct])

    async function playAudio(path: string, volume = 1) {
        const audio = audioRef.current
        if (!audio) return
        setAudioError(false)
        audio.pause()
        audio.src = publicAsset(path)
        audio.volume = volume
        audio.currentTime = 0
        try {
            await audio.play()
        } catch (error) {
            if (!(error instanceof DOMException && error.name === 'AbortError')) setAudioError(true)
        }
    }

    function moveWord(id: number) {
        if (answerLocked) return
        setSelected((current) => current.includes(id)
            ? current.filter((wordId) => wordId !== id)
            : [...current, id])
        setResult(null)
        const path = findWordAudio(words[id], wordAudio)
        if (path) void playAudio(path)
    }

    async function checkSentence() {
        if (answerLocked || selected.length !== words.length) return
        setChecking(true)
        setCheckError(false)
        try {
            const matches = onCheck ? await onCheck(exercise.id, selected) : matchesSentenceOrder(words, selected)
            if (matches === null) return
            setResult(matches ? 'correct' : 'incorrect')
            void playAudio(matches ? '/audio/ratt.mp3' : '/audio/fel.mp3', 0.1)
            if (matches && isLast) onNext()
        } catch {
            setCheckError(true)
        } finally {
            setChecking(false)
        }
    }

    return <div className="exercise-card-layout">
        <section className="pronunciation-card pronunciation-exercise-card">
            <p className="pronunciation-instruction">{text.instructions}</p>
            <div className="sentence-with-audio">
                <ListenButton onClick={() => { if (exercise.audio) void playAudio(exercise.audio) }}
                    disabled={!exercise.audio} />
                <p>{text.undoInstruction}</p>
                <div className="builder-answer">
                    <button type="button" className="listen-icon-button builder-reset"
                        aria-label={text.clear} title={text.clear} disabled={answerLocked || selected.length === 0}
                        onClick={() => { setSelected([]); setResult(null) }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="m9 10-5 5 5 5M4 15h11a5 5 0 0 0 0-10h-3" />
                        </svg>
                    </button>
                    <ol className="builder-words" lang="sv" aria-label={text.yourSentence}>
                        {selected.length === 0 && <li>{text.placeholder}</li>}
                        {selected.map((id) => <li key={id}>
                            <button type="button" className="reading-choice" disabled={answerLocked}
                                aria-label={text.removeWord.replace('{word}', () => words[id])}
                                onClick={() => moveWord(id)}>{words[id]}</button>
                        </li>)}
                    </ol>
                </div>
            </div>
            <div className="builder-words" lang="sv" role="group" aria-label={text.wordBank}>
                {bank.map((id) => <button key={id} type="button" className="reading-choice"
                    disabled={answerLocked || selected.includes(id)} onClick={() => moveWord(id)}>{words[id]}</button>)}
            </div>
            {!correct && <div className="reading-finish-actions">
                <button type="button" className="exercise-button" onClick={checkSentence}
                    disabled={checking || selected.length !== words.length}>{text.check}</button>
            </div>}
            {result === 'incorrect' && <p role="status">{text.tryAgain}</p>}
            {checkError && <p role="alert">{text.checkError}</p>}
            {audioError && <p role="alert">{feedback.audioPlay}</p>}
            <audio ref={audioRef} preload="none" />
        </section>
        {correct && !isLast && <button ref={nextButton} type="button"
            className="exercise-button choice-next-button" onClick={onNext}>{buttons.nextSentence}</button>}
    </div>
}

export default function SentenceBuilder({ childId, onReturnToStart, onProfileUnavailable, onOpenPond, onReturnToActivities }: Props) {
    const { sentenceBuilder: text, buttons, choice, pronunciation } = useTranslations()
    const [runId, setRunId] = useState('')
    const [round, setRound] = useState<Exercise[]>([])
    const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
    const [retry, setRetry] = useState(0)
    const [index, setIndex] = useState(0)
    const headingRef = useRef<HTMLHeadingElement>(null)
    const finished = round.length > 0 && index >= round.length

    useEffect(() => {
        const controller = new AbortController()
        async function load() {
            try {
                const url = childId === null ? '/api/exercises' : `/api/children/${childId}/pond/rounds`
                const response = await fetchExercise(url, {
                    method: childId === null ? 'GET' : 'POST', signal: controller.signal, cache: 'no-store',
                })
                if (childId !== null && (response.status === 401 || response.status === 404)) {
                    if (!controller.signal.aborted) onProfileUnavailable()
                    return
                }
                if (!response.ok) throw new Error()
                let data: { runId: string | null; exercises: Exercise[] }
                if (childId === null) {
                    const exercises: Exercise[] = await response.json()
                    data = {
                        runId: crypto.randomUUID(),
                        exercises: shuffle(exercises.filter((exercise) => exercise.audio && sentenceWordList(exercise.text).length > 1)).slice(0, 5),
                    }
                } else {
                    data = await response.json()
                }
                if (controller.signal.aborted) return
                setRound(data.exercises)
                setRunId(data.runId ?? '')
                setLoadState('ready')
            } catch {
                if (!controller.signal.aborted) setLoadState('error')
            }
        }
        void load()
        return () => controller.abort()
    }, [childId, onProfileUnavailable, retry])

    useEffect(() => {
        window.scrollTo(0, 0)
        if (finished) headingRef.current?.focus()
    }, [index, finished])

    function startNewRound() {
        setLoadState('loading')
        setIndex(0)
        setRetry((current) => current + 1)
    }

    async function checkAnswer(exerciseId: number, selected: number[]) {
        const response = await fetchExercise(`/api/children/${childId}/pond/rounds/${runId}/answers`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ exerciseId, selected }), signal: AbortSignal.timeout(15000),
        })
        if (response.status === 401 || response.status === 404) {
            onProfileUnavailable()
            return null
        }
        if (!response.ok) throw new Error('answer')
        const data: { correct: boolean } = await response.json()
        return data.correct
    }

    return <>
        <ExerciseNavigation onBack={onReturnToActivities} backLabel={text.changeActivity}
            onReturnHome={onReturnToStart} />
        <ExerciseHeading title={text.title} />
        {loadState === 'loading' ? <p role="status">{pronunciation.loading}</p> : loadState === 'error' ? (
            <section className="pronunciation-card exercise-status-card">
                <p role="alert">{text.loadError}</p>
                <button type="button" className="exercise-button" onClick={startNewRound}>{buttons.retry}</button>
            </section>
        ) : finished ? (
            <section className="pronunciation-card exercise-status-card">
                <h2 ref={headingRef} tabIndex={-1}>{choice.finished}</h2>
                <p>{text.completed.replace('{count}', String(round.length))}</p>
                {(isDemo || childId !== null) && (
                    <PondReward key={runId} childId={childId} runId={runId}
                        onOpenPond={onOpenPond} onProfileUnavailable={onProfileUnavailable} />
                )}
                <div className="reading-finish-actions">
                    <button type="button" className="exercise-button" onClick={startNewRound}>{buttons.playAgain}</button>
                    <button type="button" className="exercise-button" onClick={onReturnToStart}>{buttons.returnHome}</button>
                </div>
            </section>
        ) : round[index] ? (
            <SentenceQuestion key={`${round[index].id}-${index}`} exercise={round[index]}
                isLast={index === round.length - 1} onNext={() => setIndex((current) => current + 1)}
                onCheck={childId === null ? undefined : checkAnswer} />
        ) : <section className="pronunciation-card exercise-status-card"><p role="status">{text.empty}</p></section>}
    </>
}
