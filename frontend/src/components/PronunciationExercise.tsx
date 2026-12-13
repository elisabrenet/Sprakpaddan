import { useEffect, useRef, useState } from 'react'

const exercises = [
    {
        text: 'Vi såg en räv.',
        audio: '/audio/visågenräv2.mp3',
    },
    {
        text: 'Vi såg en hare.',
        audio: '/audio/visågenhare.mp3',
    },
    {
        text: 'Musen satt i en bur.',
        audio: '/audio/musensattienbur.mp3',
    },
]

function PronunciationExercise() {
    const [exerciseIndex, setExerciseIndex] = useState(0)
    const [error, setError] = useState('')
    const audioRef = useRef<HTMLAudioElement>(null)
    const exercise = exercises[exerciseIndex]

    useEffect(() => {
        const audio = audioRef.current

        return () => {
            audio?.pause()
        }
    }, [])

    async function playSentence() {
        const audio = audioRef.current
        if (!audio) return

        setError('')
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

    function nextSentence() {
        audioRef.current?.pause()
        setError('')
        setExerciseIndex((index) => (index + 1) % exercises.length)
    }

    return (
        <section>
            <p>Lyssna på meningen. Prova sedan att säga den själv.</p>
            <h2>{exercise.text}</h2>

            <audio
                ref={audioRef}
                src={exercise.audio}
                preload="none"
                onError={() => setError('Ljudfilen kunde inte laddas.')}
            />

            <button type="button" className="exercise-button" onClick={playSentence}>
                Lyssna på meningen
            </button>
            <button type="button" className="exercise-button" onClick={nextSentence}>
                Nästa mening
            </button>
            <p role="status">{error}</p>
        </section>
    )
}

export default PronunciationExercise
