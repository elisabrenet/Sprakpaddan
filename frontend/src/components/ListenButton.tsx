type Props = { onClick: () => void; disabled?: boolean }

function ListenButton({ onClick, disabled = false }: Props) {
    return (
        <button type="button" className="listen-icon-button" onClick={onClick} disabled={disabled}
            aria-label="Lyssna på meningen" title="Lyssna på meningen">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m11 5-6 4H2v6h3l6 4V5Z" />
                <path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
            </svg>
        </button>
    )
}

export default ListenButton
