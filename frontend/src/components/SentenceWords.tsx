import wordAudio from '../data/wordAudio.json'
import { findWordAudio, splitSentence } from '../utils/sentenceWords'

type Props = {
    text: string
    onPlay: (path: string) => void
    disabled?: boolean
}

export default function SentenceWords({ text, onPlay, disabled = false }: Props) {
    return splitSentence(text).map((part, index) => {
        const path = findWordAudio(part, wordAudio)
        return path ? (
            <button key={index} type="button" className="pronunciation-word"
                aria-label={'Lyssna på ordet ' + part} title={'Lyssna på ' + part}
                disabled={disabled} onClick={() => onPlay(path)}>{part}</button>
        ) : <span key={index}>{part}</span>
    })
}
