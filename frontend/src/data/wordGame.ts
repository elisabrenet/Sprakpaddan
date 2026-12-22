import wordAudio from './wordAudio.json'
import { findWordAudio } from '../utils/sentenceWords'
import { shuffle } from '../utils/shuffle'

export const wordGameSprite = '/img/ordspel1.png'
export const wordGameThemes = ['all', 'animals', 'home', 'forest'] as const
export type WordGameTheme = typeof wordGameThemes[number]
export type WordGameMode = 'words' | 'pictures'

const themes = {
    animals: [1, 4, 8, 11, 12, 14],
    home: [3, 5, 6, 9, 13, 15, 16, 17],
    forest: [4, 8, 10, 12, 14],
}

const words = [
    ['Kyckling', '40 61 176 176'],
    ['Stjärna', '258 61 176 176'],
    ['Säng', '475 61 176 176'],
    ['Räv', '694 61 176 176'],
    ['Ring', '911 61 176 176'],
    ['Hjärta', '1129 61 176 176'],
    ['Cykel', '40 290 176 176', 'cykeln'],
    ['Björn', '258 290 176 176'],
    ['Böcker', '475 290 176 176'],
    ['Skog', '694 290 176 176', 'skogen'],
    ['Katt', '911 290 176 176', 'katten'],
    ['Mus', '1129 290 176 176', 'musen'],
    ['Bord', '146 518 176 176', 'bordet'],
    ['Hare', '365 518 176 176'],
    ['Kjol', '583 518 176 176'],
    ['Kruka', '802 518 176 176', 'krukan'],
    ['Tårta', '1021 518 176 176'],
] as const

const cards = words.map(([word, viewBox, recording], index) => ({
    id: index + 1,
    word,
    viewBox,
    audio: findWordAudio(word, wordAudio) ?? (recording && findWordAudio(recording, wordAudio)),
}))

export type WordGameCard = typeof cards[number]

export function getWordGameCard(image?: string) {
    if (!image?.startsWith(wordGameSprite + '#')) return undefined
    return cards[Number(image.slice(wordGameSprite.length + 1)) - 1]
}

export function matchesWordGameTheme(card: WordGameCard | undefined, theme: WordGameTheme) {
    return theme === 'all' || (card !== undefined && themes[theme].includes(card.id))
}

export function pictureChoices(card: WordGameCard, theme: WordGameTheme) {
    const others = cards.filter((option) => option.id !== card.id)
    const matching = shuffle(others.filter((option) => matchesWordGameTheme(option, theme)))
    const remaining = shuffle(others.filter((option) => !matchesWordGameTheme(option, theme)))
    return shuffle([card, ...[...matching, ...remaining].slice(0, 2)])
}
