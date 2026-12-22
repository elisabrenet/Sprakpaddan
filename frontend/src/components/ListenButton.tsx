import { useTranslations } from '../i18n'
type Props = { onClick: () => void; onStop?: () => void; disabled?: boolean }

function ListenButton({ onClick, onStop, disabled = false }: Props) {
    const { buttons } = useTranslations()
    return (
        <span className="sentence-audio-controls">
        <button type="button" className="listen-icon-button" onClick={onClick} disabled={disabled}
            aria-label={buttons.listenSentence} title={buttons.listenSentence}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m11 5-6 4H2v6h3l6 4V5Z" />
                <path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
            </svg>
        </button>
        {onStop && <button type="button" className="listen-icon-button" onClick={onStop} disabled={disabled}
            aria-label={buttons.stopPlayback} title={buttons.stopPlayback}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
                strokeLinecap="round" aria-hidden="true">
                <path d="M8 5v14M16 5v14" />
            </svg>
        </button>}
        </span>
    )
}

export default ListenButton
