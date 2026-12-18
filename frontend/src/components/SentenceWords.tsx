import wordAudio from '../data/wordAudio.json'
import { findWordAudio, splitSentence } from '../utils/sentenceWords'
import { useTranslations } from '../i18n'

type Props = {
    text: string
    onPlay: (path: string) => void
    disabled?: boolean
}

export default function SentenceWords({ text, onPlay, disabled = false }: Props) {
    const { buttons } = useTranslations()
    return splitSentence(text).map((part, index) => {
        const path = findWordAudio(part, wordAudio)
        return path ? (
            <button key={index} type="button" className="pronunciation-word"
                aria-label={buttons.listenWord.replace('{word}', () => part)} title={buttons.listenTo.replace('{word}', () => part)}
                disabled={disabled} onClick={() => onPlay(path)}>{part}</button>
        ) : <span key={index}>{part}</span>
    })
}
