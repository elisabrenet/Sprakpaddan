import { useEffect, useRef, useState } from 'react'
import ListenButton from './ListenButton'
import LocalRecording from './LocalRecording'
import HomeReturnButton from './HomeReturnButton'
import ExerciseNavigation from './ExerciseNavigation'
import ExerciseHeading from './ExerciseHeading'
import SentenceWords from './SentenceWords'
import { fetchExercise, publicAsset } from '../demo'
import { shuffle } from '../utils/shuffle'
import { soundSymbol, useTranslations, type FeedbackState } from '../i18n'

type Exercise = {
    id: number
    text: string
    difficulty: number
    audio: string | null
}

type SoundCategory = {
    id: number
    code: string
    name: string
}

type PronunciationCategory = SoundCategory | { code: null }

type PronunciationExerciseProps = {
    onReturnToStart: () => void
    childId: number | null
    onProfileUnavailable: () => void
}

function PronunciationExercise({ onReturnToStart, childId, onProfileUnavailable }: PronunciationExerciseProps) {
    const { buttons, choice, feedback, home, pronunciation, pronunciationCategories } = useTranslations()
    const [exerciseIndex, setExerciseIndex] = useState(0)
    const [savingCompletion, setSavingCompletion] = useState(false)
    const [error, setError] = useState<FeedbackState>('')
    const finishHeading = useRef<HTMLHeadingElement>(null)
    const audioRef = useRef<HTMLAudioElement>(null)
    const recordingAudioRef = useRef<HTMLAudioElement>(null)
    const [recordingActive, setRecordingActive] = useState(false)
    const [hasRecording, setHasRecording] = useState(false)
    const playback = useRef<{ key: string; sentence: boolean } | null>(null)
    const completion = useRef<{ key: string; requestId: string; saved: boolean } | null>(null)
    const savingRef = useRef(false)
    const [exercises, setExercises] = useState<Exercise[]>([])
    const [loading, setLoading] = useState(false)
    const [categories, setCategories] = useState<SoundCategory[]>([])
    const [categoryError, setCategoryError] = useState<FeedbackState>('')
    const [selectedCategory, setSelectedCategory] = useState<PronunciationCategory | null>(null)
    const exercise = exercises[exerciseIndex]
    const finished = exercises.length > 0 && exerciseIndex >= exercises.length
    const exerciseKey = `${childId}-${exercise?.id}-${exerciseIndex}`

    useEffect(() => {
        window.scrollTo(0, 0)
        if (finished) finishHeading.current?.focus()
    }, [selectedCategory, finished])

    useEffect(() => {
        const controller = new AbortController()

        async function loadCategories() {
            try {
                const url = childId === null ? '/api/sound-categories' : `/api/children/${childId}/training`
                const response = await fetchExercise(url, {
                    signal: controller.signal,
                    cache: 'no-store',
                })

                if (response.status === 401 || response.status === 404) {
                    if (!controller.signal.aborted) onProfileUnavailable()
                    return
                }

                if (!response.ok) {
                    throw new Error()
                }

                const data: SoundCategory[] | {
                    allCategories: boolean; categoryCodes: string[]; categories: SoundCategory[]
                } = await response.json()
                const available = Array.isArray(data) ? data : data.categories.filter(
                    (category) => data.allCategories || data.categoryCodes.includes(category.code)
                )

                if (!controller.signal.aborted) {
                    setCategories(available)
                }
            } catch {
                if (!controller.signal.aborted) {
                    setCategoryError('categoriesLoad')
                }
            }
        }

        loadCategories()

        return () => controller.abort()
    }, [childId, onProfileUnavailable])

    useEffect(() => {
        if (selectedCategory === null) return

        const category = selectedCategory
        const controller = new AbortController()

        async function loadExercises() {
            try {
                const base = childId === null ? '/api/exercises' : `/api/children/${childId}/exercises`
                const url = category.code === null ? base : `${base}?category=${encodeURIComponent(category.code)}`

                const response = await fetchExercise(url, {
                    signal: controller.signal,
                    cache: 'no-store',
                })

                if (response.status === 401 || response.status === 404) {
                    if (!controller.signal.aborted) onProfileUnavailable()
                    return
                }

                if (!response.ok) {
                    throw new Error()
                }

                const data: Exercise[] = await response.json()

                if (!controller.signal.aborted) {
                    setExercises(shuffle(data))
                }
            } catch {
                if (!controller.signal.aborted) {
                    setError('pronunciationLoad')
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false)
                }
            }
        }

        loadExercises()

        return () => controller.abort()
    }, [selectedCategory, childId, onProfileUnavailable])

    useEffect(() => {
        const audio = audioRef.current

        return () => {
            audio?.pause()
        }
    }, [loading, selectedCategory])

    async function playAudio(path: string, sentence = false) {
        const audio = audioRef.current
        if (!audio || (sentence && recordingActive)) return

        recordingAudioRef.current?.pause()
        setError('')
        audio.pause()
        playback.current = { key: exerciseKey, sentence }
        audio.src = publicAsset(path)
        audio.currentTime = 0

        try {
            await audio.play()
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') {
                return
            }

            setError('audioPlay')
        }
    }

    function playSentence() {
        if (exercise?.audio) void playAudio(exercise.audio, true)
    }

    function stopPlayback() {
        playback.current = null
        const audio = audioRef.current
        if (!audio) return
        audio.pause()
        audio.currentTime = 0
    }

    async function saveAfterPlayback() {
        const finished = playback.current
        playback.current = null
        if (!finished?.sentence || finished.key !== exerciseKey || childId === null || !exercise || savingRef.current) return
        if (completion.current?.key !== exerciseKey) {
            completion.current = { key: exerciseKey, requestId: crypto.randomUUID(), saved: false }
        }
        const pending = completion.current
        if (pending.saved) return
        savingRef.current = true
        setSavingCompletion(true)
        try {
            const response = await fetch(`/api/children/${childId}/completions`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ exerciseId: exercise.id, requestId: pending.requestId }),
                signal: AbortSignal.timeout(15000),
            })
            if (response.status === 401 || response.status === 404) { onProfileUnavailable(); return }
            if (!response.ok) throw new Error()
            pending.saved = true
        } catch {
            setError('pronunciationSave')
        } finally {
            savingRef.current = false
            setSavingCompletion(false)
        }
    }

    function resetSentence() {
        playback.current = null
        audioRef.current?.pause()
        setHasRecording(false)
        setError('')
    }

    function nextSentence() {
        resetSentence()
        setExerciseIndex((index) => index + 1)
    }

    function recordingReady(available: boolean) {
        if (available && exerciseIndex === exercises.length - 1) nextSentence()
        else setHasRecording(available)
    }

    function selectCategory(category: PronunciationCategory | null) {
        resetSentence()
        completion.current = null
        setExerciseIndex(0)
        setExercises([])
        setLoading(category !== null)
        setSelectedCategory(category)
    }

    if (selectedCategory === null) {
        return (
            <>
                <HomeReturnButton onClick={onReturnToStart} />
                <ExerciseHeading title={home.pronunciation} />
                <section className="pronunciation-card sound-selection-card">
                    <div className="sound-selection-header">
                        <svg className="sound-selection-mascot" viewBox="45 113 917 851"
                            aria-hidden="true" focusable="false">
                            <image href={publicAsset('/img/speechnobubble.png')} width="1024" height="1024" />
                        </svg>
                        <h2>{pronunciation.chooseSound}</h2>
                    </div>
                    <div className="sound-category-options" role="group" aria-label={pronunciationCategories.chooseCategory}>
                        <button
                            type="button"
                            className="exercise-button mixed-category-button"
                            onClick={() => selectCategory({ code: null })}
                        >
                            {pronunciationCategories.mixed}
                        </button>
                        <div className="sound-category-row" style={categories.length < 3 ? {
                            gridTemplateColumns: `repeat(${Math.max(categories.length, 1)}, minmax(0, 1fr))`,
                            maxWidth: categories.length * 160,
                        } : undefined}>
                            {categories.map((category) => {
                                const symbol = soundSymbol(category.name)
                                return (
                                    <button key={category.id} type="button" className="exercise-button"
                                        aria-label={pronunciationCategories.soundName.replace('{symbol}', () => symbol)}
                                        onClick={() => selectCategory(category)}>
                                        <span className="sound-category-symbol" aria-hidden="true">{symbol}</span>
                                        <span className="sound-category-label" aria-hidden="true">
                                            {pronunciationCategories.sound}
                                        </span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>
                    {categoryError && <p role="status">{feedback[categoryError]}</p>}
                </section>
            </>
        )
    }

    if (finished) return <>
        <HomeReturnButton onClick={onReturnToStart} />
        <ExerciseHeading title={home.pronunciation} />
        <section className="pronunciation-card exercise-status-card" aria-labelledby="pronunciation-finished-title">
            <h2 ref={finishHeading} id="pronunciation-finished-title" tabIndex={-1}>{choice.finished}</h2>
            <p>{pronunciation.completed.replace('{count}', String(exercises.length))}</p>
            <div className="reading-finish-actions">
                <button type="button" className="exercise-button" onClick={() => selectCategory(null)}>{buttons.backToSounds}</button>
                <button type="button" className="exercise-button" onClick={onReturnToStart}>{buttons.returnHome}</button>
            </div>
        </section>
    </>

    const categoryName = selectedCategory.code === null
        ? pronunciationCategories.mixed
        : pronunciationCategories.soundName.replace('{symbol}', () => soundSymbol(selectedCategory.name))

    return (
        <>
            <ExerciseNavigation onBack={() => selectCategory(null)} backLabel={buttons.backToSounds}
                onReturnHome={onReturnToStart} disabled={savingCompletion} />
            <ExerciseHeading title={home.pronunciation} />
            <div className="exercise-card-layout">
                <section className="pronunciation-card pronunciation-exercise-card" aria-label={pronunciation.category.replace('{category}', () => categoryName)}>
                    {loading ? (
                        <p role="status">{pronunciation.loading}</p>
                    ) : !exercise ? (
                        <p role="status">
                            {error ? feedback[error] : pronunciation.empty}
                        </p>
                    ) : (
                        <>
                            <p className="pronunciation-instruction">
                                {pronunciation.instructions}
                            </p>
                            <div className="sentence-with-audio">
                            <h3><SentenceWords text={exercise.text}
                                    onPlay={(path) => void playAudio(path)} /></h3>
                            <ListenButton onClick={playSentence} disabled={!exercise.audio || recordingActive} />
                            </div>
                            {!exercise.audio && <p>{pronunciation.missingAudio}</p>}

                            <audio
                                ref={audioRef}
                                src={exercise.audio ? publicAsset(exercise.audio) : undefined}
                                preload="none"
                                onEnded={() => void saveAfterPlayback()}
                                onError={() => setError('audioLoad')}
                            />

                            <LocalRecording key={exerciseKey} audioRef={recordingAudioRef}
                                onStopExample={stopPlayback} onRecordingChange={setRecordingActive}
                                onClipChange={recordingReady} />
                            {error && <p role="status">{feedback[error]}</p>}
                        </>
                    )}
                </section>
                {!loading && exercise && hasRecording && exerciseIndex < exercises.length - 1 && (
                    <button type="button" className="exercise-button next-sentence-button"
                        onClick={nextSentence} disabled={savingCompletion || recordingActive}>
                        {buttons.nextSentence}
                        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                            <path fill="currentColor" d="M13 3h3v3h3v3h3v6h-3v3h-3v3h-3v-6H2V9h11V3Z" />
                        </svg>
                    </button>
                )}
            </div>
        </>
    )
}

export default PronunciationExercise
