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

    if (activity) return <>
        {activity === 'builder' ? <SentenceBuilder {...props} onOpenPond={onOpenPond} /> : <ChoiceExercise mode="reading" {...props} />}
        <button type="button" className="account-mode-button" onClick={() => setActivity(null)}>
            {text.changeActivity}
        </button>
    </>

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
