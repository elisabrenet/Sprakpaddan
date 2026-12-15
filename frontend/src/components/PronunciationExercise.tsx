import { useEffect, useRef, useState } from 'react'
import ListenButton from './ListenButton'
import HomeReturnButton from './HomeReturnButton'
import ExerciseHeading from './ExerciseHeading'
import wordAudio from '../data/wordAudio.json'
import { findWordAudio, splitSentence } from '../utils/sentenceWords'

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

function shuffleExercises(exercises: Exercise[]) {
    const shuffled = [...exercises]

    for (let index = shuffled.length - 1; index > 0; index--) {
        const randomIndex = Math.floor(Math.random() * (index + 1))
        ;[shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]]
    }

    return shuffled
}

type PronunciationExerciseProps = {
    onReturnToStart: () => void
    childId: number | null
    onProfileUnavailable: () => void
}

function PronunciationExercise({ onReturnToStart, childId, onProfileUnavailable }: PronunciationExerciseProps) {
    const [exerciseIndex, setExerciseIndex] = useState(0)
    const [savingCompletion, setSavingCompletion] = useState(false)
    const [error, setError] = useState('')
    const audioRef = useRef<HTMLAudioElement>(null)
    const playback = useRef<{ key: string; sentence: boolean } | null>(null)
    const completion = useRef<{ key: string; requestId: string; saved: boolean } | null>(null)
    const savingRef = useRef(false)
    const [exercises, setExercises] = useState<Exercise[]>([])
    const [loading, setLoading] = useState(false)
    const [categories, setCategories] = useState<SoundCategory[]>([])
    const [categoryError, setCategoryError] = useState('')
    const [selectedCategory, setSelectedCategory] = useState<{
        code: string | null
        name: string
    } | null>(null)
    const exercise = exercises[exerciseIndex % exercises.length]
    const exerciseKey = `${childId}-${exercise?.id}-${exerciseIndex}`

    useEffect(() => {
        window.scrollTo(0, 0)
    }, [selectedCategory])

    useEffect(() => {
        const controller = new AbortController()

        async function loadCategories() {
            try {
                const url = childId === null ? '/api/sound-categories' : `/api/children/${childId}/training`
                const response = await fetch(url, {
                    signal: controller.signal,
                    cache: 'no-store',
                })

                if (response.status === 401 || response.status === 404) {
                    if (!controller.signal.aborted) onProfileUnavailable()
                    return
                }

                if (!response.ok) {
                    throw new Error('Ljudkategorierna kunde inte hämtas.')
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
                    setCategoryError('Ljudkategorierna kunde inte hämtas.')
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

                const response = await fetch(url, {
                    signal: controller.signal,
                    cache: 'no-store',
                })

                if (response.status === 401 || response.status === 404) {
                    if (!controller.signal.aborted) onProfileUnavailable()
                    return
                }

                if (!response.ok) {
                    throw new Error('Övningarna kunde inte hämtas.')
                }

                const data: Exercise[] = await response.json()

                if (!controller.signal.aborted) {
                    setExercises(category.code === null ? shuffleExercises(data) : data)
                }
            } catch {
                if (!controller.signal.aborted) {
                    setError('Övningarna kunde inte hämtas. Försök igen senare.')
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
        if (!audio) return

        setError('')
        audio.pause()
        playback.current = { key: exerciseKey, sentence }
        audio.src = path
        audio.currentTime = 0

        try {
            await audio.play()
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') {
                return
            }

            setError('Ljudet kunde inte spelas upp. Försök igen.')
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
            setError('Övningen kunde inte sparas. Spela hela meningen igen för att försöka på nytt.')
        } finally {
            savingRef.current = false
            setSavingCompletion(false)
        }
    }

    function nextSentence() {
        playback.current = null
        audioRef.current?.pause()
        setError('')
        setExerciseIndex((index) => index + 1)
    }

    function selectCategory(code: string | null, name: string) {
        playback.current = null
        completion.current = null
        audioRef.current?.pause()
        setExerciseIndex(0)
        setExercises([])
        setError('')
        setLoading(true)
        setSelectedCategory({ code, name })
    }

    function returnToCategories() {
        playback.current = null
        audioRef.current?.pause()
        setSelectedCategory(null)
        setExercises([])
        setExerciseIndex(0)
        setError('')
        setLoading(false)
    }

    if (selectedCategory === null) {
        return (
            <>
                <HomeReturnButton onClick={onReturnToStart} />
                <ExerciseHeading title="Uttalsträning" />
                <section className="pronunciation-card sound-selection-card">
                    <div className="sound-selection-header">
                        <svg className="sound-selection-mascot" viewBox="45 113 917 851"
                            aria-hidden="true" focusable="false">
                            <image href="/img/frogspeech1.png" width="1024" height="1024" />
                        </svg>
                        <h2>Välj ljud</h2>
                    </div>
                    <div className="sound-category-options" role="group" aria-label="Välj ljudkategori">
                        <button
                            type="button"
                            className="exercise-button mixed-category-button"
                            onClick={() => selectCategory(null, 'Blandat')}
                        >
                            Blandat
                        </button>
                        <div className="sound-category-row" style={categories.length < 3 ? {
                            gridTemplateColumns: `repeat(${Math.max(categories.length, 1)}, minmax(0, 1fr))`,
                            maxWidth: categories.length * 160,
                        } : undefined}>
                            {categories.map((category) => (
                                <button
                                    key={category.id}
                                    type="button"
                                    className="exercise-button"
                                    aria-label={category.name}
                                    onClick={() => selectCategory(category.code, category.name)}
                                >
                                    <span className="sound-category-symbol" aria-hidden="true">
                                        {category.name.replace(/-ljud$/i, '')}
                                    </span>
                                    <span className="sound-category-label" aria-hidden="true">ljud</span>
                                </button>
                            ))}
                        </div>
                    </div>
                    {categoryError && <p role="status">{categoryError}</p>}
                </section>
            </>
        )
    }

    return (
        <>
            <nav className="pronunciation-navigation" aria-label="Övningsnavigation">
                <button type="button" className="exercise-button sound-return-button"
                    onClick={returnToCategories} disabled={savingCompletion}>
                    Tillbaka till ljudval
                </button>
                <HomeReturnButton onClick={onReturnToStart} disabled={savingCompletion} />
            </nav>
            <ExerciseHeading title="Uttalsträning" categoryName={selectedCategory.name} />
            <section className="pronunciation-card pronunciation-exercise-card" aria-label={`Övning: ${selectedCategory.name}`}>
                {loading ? (
                    <p role="status">Hämtar övningar…</p>
                ) : !exercise ? (
                    <p role="status">
                        {error || 'Det finns inga övningar i den här kategorin ännu.'}
                    </p>
                ) : (
                    <>
                        <p>Lyssna på meningen. Prova sedan att säga den själv.</p>
                        <div className="sentence-with-audio">
                        <h3>{splitSentence(exercise.text).map((part, index) => {
                            const path = findWordAudio(part, wordAudio)
                            return path ? (
                                <button key={index} type="button" className="pronunciation-word"
                                    aria-label={`Lyssna på ordet ${part}`} title={`Lyssna på ${part}`}
                                    onClick={() => void playAudio(path)}>{part}</button>
                            ) : <span key={index}>{part}</span>
                        })}</h3>
                        <ListenButton onClick={playSentence} onStop={stopPlayback} disabled={!exercise.audio} />
                        </div>
                        {!exercise.audio && <p>Den här meningen saknar ljud just nu.</p>}

                        <audio
                            ref={audioRef}
                            src={exercise.audio ?? undefined}
                            preload="none"
                            onEnded={() => void saveAfterPlayback()}
                            onError={() => setError('Ljudfilen kunde inte laddas.')}
                        />

                        <button type="button" className="exercise-button next-sentence-button"
                            onClick={nextSentence} disabled={savingCompletion}>
                            Nästa mening
                            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                                <path fill="currentColor" d="M13 3h3v3h3v3h3v6h-3v3h-3v3h-3v-6H2V9h11V3Z" />
                            </svg>
                        </button>
                        {error && <p role="status">{error}</p>}
                    </>
                )}
            </section>
        </>
    )
}

export default PronunciationExercise
