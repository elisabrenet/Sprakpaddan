import { normalizeWord } from '../../../shared/sentenceWords.js'

export { splitSentence, sentenceWordList, matchesSentenceOrder } from '../../../shared/sentenceWords.js'

export function findWordAudio(
    word: string,
    recordings: Record<string, string>
): string | undefined {
    const key = normalizeWord(word)

    // Texten "i dag" använder inspelningen idag.mp3.
    const audioKey = key === 'i dag' ? 'idag' : key

    return Object.hasOwn(recordings, audioKey)
        ? recordings[audioKey]
        : undefined
}
