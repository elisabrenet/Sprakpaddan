import ChoiceExercise from './ChoiceExercise'
import type { ChoiceExerciseProps } from './ChoiceExercise'

function WordGame(props: Omit<ChoiceExerciseProps, 'mode'>) {
    return <ChoiceExercise {...props} mode="wordgame" />
}

export default WordGame
