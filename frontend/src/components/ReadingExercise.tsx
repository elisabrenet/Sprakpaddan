import { useState } from 'react'
import ChoiceExercise from './ChoiceExercise'
import SentenceBuilder from './SentenceBuilder'
import HomeReturnButton from './HomeReturnButton'
import ExerciseHeading from './ExerciseHeading'
import { useTranslations } from '../i18n'

type Props = {
    onOpenPond: () => void
    childId: number | null
    onReturnToStart: () => void
    onProfileUnavailable: () => void
}

export default function ReadingExercise({ onOpenPond, ...props }: Props) {
    const { home, sentenceBuilder: text } = useTranslations()
    const [activity, setActivity] = useState<'questions' | 'builder' | null>(null)

    const exerciseProps = { ...props, onReturnToActivities: () => setActivity(null) }

    if (activity === 'builder') return <SentenceBuilder {...exerciseProps} onOpenPond={onOpenPond} />
    if (activity === 'questions') return <ChoiceExercise mode="reading" {...exerciseProps} />

    return <>
        <HomeReturnButton onClick={props.onReturnToStart} />
        <ExerciseHeading title={home.reading} />
        <section className="pronunciation-card exercise-status-card">
            <h2>{text.chooseActivity}</h2>
            <div className="reading-finish-actions">
                <button type="button" className="exercise-button" onClick={() => setActivity('questions')}>
                    {text.readAndAnswer}
                </button>
                <button type="button" className="exercise-button" onClick={() => setActivity('builder')}>
                    {text.title}
                </button>
            </div>
        </section>
    </>
}
