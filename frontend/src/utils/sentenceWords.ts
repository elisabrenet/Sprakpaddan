function normalizeWord(word: string): string {
    return word.normalize('NFC').toLocaleLowerCase('sv-SE')
}

export function splitSentence(text: string): string[] {
    // Behåll "i dag" tillsammans samt bevara mellanrum och skiljetecken.
    return text.split(
        /((?<!\p{L})i dag(?!\p{L})|\p{L}+(?:[-'’]\p{L}+)*)/giu
    ).filter((part) => part !== '')
}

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

export function sentenceWordList(text: string): string[] {
    return splitSentence(text.normalize('NFC')).filter((part) => /\p{L}/u.test(part))
}

export function matchesSentenceOrder(words: readonly string[], selected: readonly number[]): boolean {
    const normalized = words.map(normalizeWord)
    return words.length > 0 && selected.length === words.length
        && new Set(selected).size === words.length
        && selected.every((id, index) => normalized[id] === normalized[index])
}
