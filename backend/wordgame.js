import { answerChoice, choiceExercises, createChoiceRouter } from './choice-exercises.js'

export const wordgameExercises = (db, childId = null) => choiceExercises(db, 'word_game', childId)
export const answerWordgame = (pool, exerciseId, body, childId = null, parentId = null) =>
    answerChoice(pool, 'word_game', exerciseId, body, childId, parentId)
export const createWordgameRouter = (pool) => createChoiceRouter(pool, 'word_game')
