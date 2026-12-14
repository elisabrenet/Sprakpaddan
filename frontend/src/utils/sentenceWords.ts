export function splitSentence(text: string): string[] {
    // Behåll mellanrum och skiljetecken exakt som i den ursprungliga meningen.
    return text.split(/(\p{L}+(?:[-'’]\p{L}+)*)/u).filter((part) => part !== '')
}

export function findWordAudio(word: string, recordings: Record<string, string>): string | undefined {
    const key = word.normalize('NFC').toLocaleLowerCase('sv-SE')
    return Object.hasOwn(recordings, key) ? recordings[key] : undefined
}
