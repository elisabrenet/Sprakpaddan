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
    const key = word.normalize('NFC').toLocaleLowerCase('sv-SE')

    // Texten "i dag" använder inspelningen idag.mp3.
    const audioKey = key === 'i dag' ? 'idag' : key

    return Object.hasOwn(recordings, audioKey)
        ? recordings[audioKey]
        : undefined
}