import { answerChoice, choiceExercises, createChoiceRouter } from './choice-exercises.js'

export const readingExercises = (db, childId = null) => choiceExercises(db, 'reading', childId)
export const answerReading = (pool, exerciseId, body, childId = null, parentId = null) =>
    answerChoice(pool, 'reading', exerciseId, body, childId, parentId)
export const createReadingRouter = (pool) => createChoiceRouter(pool, 'reading')
