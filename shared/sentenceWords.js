export function normalizeWord(word) {
    return word.normalize('NFC').toLocaleLowerCase('sv-SE')
}

export function splitSentence(text) {
    // Behåll "i dag" tillsammans samt bevara mellanrum och skiljetecken.
    return text.split(
        /((?<!\p{L})i dag(?!\p{L})|\p{L}+(?:[-'’]\p{L}+)*)/giu
    ).filter((part) => part !== '')
}

export function sentenceWordList(text) {
    return splitSentence(text.normalize('NFC')).filter((part) => /\p{L}/u.test(part))
}

export function matchesSentenceOrder(words, selected) {
    const normalized = words.map(normalizeWord)
    return words.length > 0 && selected.length === words.length
        && new Set(selected).size === words.length
        && selected.every((id, index) => normalized[id] === normalized[index])
}
