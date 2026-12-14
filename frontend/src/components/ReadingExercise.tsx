import ChoiceExercise from './ChoiceExercise'
import type { ChoiceExerciseProps } from './ChoiceExercise'

function ReadingExercise(props: Omit<ChoiceExerciseProps, 'mode'>) {
    return <ChoiceExercise {...props} mode="reading" />
}

export default ReadingExercise
