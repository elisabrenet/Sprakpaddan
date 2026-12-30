import { publicAsset } from '../demo'
import { wordGameSprite, wordGameThemes, type WordGameCard, type WordGameMode, type WordGameTheme } from '../data/wordGame'
import { useTranslations } from '../i18n'

type OptionsProps = {
    game: WordGameMode
    theme: WordGameTheme
    count: number
    onGameChange: (game: WordGameMode) => void
    onThemeChange: (theme: WordGameTheme) => void
    onStart: () => void
}

export function WordGameOptions({ game, theme, count, onGameChange, onThemeChange, onStart }: OptionsProps) {
    const { wordGame } = useTranslations()
    const mission = count === 0 ? wordGame.empty : count === 1 ? wordGame.singleMission
        : wordGame.missions[theme].replace('{count}', String(count))
    return (
        <section className="pronunciation-card exercise-status-card wordgame-panel" aria-labelledby="wordgame-menu-title">
            <header className="wordgame-banner wordgame-menu-banner">
                <div>
                    <h2 id="wordgame-menu-title">{wordGame.chooseGame}</h2>
                    <p aria-live="polite">{mission}</p>
                </div>
                <WordGameMascot className="wordgame-banner-mascot" />
            </header>
            <div className="wordgame-settings">
                <fieldset>
                    <legend>{wordGame.mode}</legend>
                    <div className="wordgame-modes">
                        {(['words', 'pictures'] as const).map((option) => (
                            <label key={option}>
                                <input className="visually-hidden" type="radio" name="wordgame-mode" checked={game === option}
                                    onChange={() => onGameChange(option)} />
                                <span className="wordgame-mode-tile">
                                    <span className="wordgame-mode-icon">
                                        <WordGameIcon type={option === 'words' ? 'picture' : 'listen'} />
                                    </span>
                                    <strong>{wordGame[option]}</strong>
                                </span>
                            </label>
                        ))}
                    </div>
                </fieldset>
                <fieldset>
                    <legend>{wordGame.theme}</legend>
                    <div className="wordgame-themes">
                        {wordGameThemes.map((option) => (
                            <label key={option}>
                                <input className="visually-hidden" type="radio" name="wordgame-theme" checked={theme === option}
                                    onChange={() => onThemeChange(option)} />
                                <span>{wordGame.themes[option]}</span>
                            </label>
                        ))}
                    </div>
                </fieldset>
            </div>
            <button type="button" className="exercise-button wordgame-primary" disabled={count === 0} onClick={onStart}>
                {wordGame.start}<WordGameIcon type="next" />
            </button>
        </section>
    )
}

export function WordGameProgress({ completed, total }: { completed: number; total: number }) {
    const { wordGame } = useTranslations()
    const frogPosition = 100 * (completed + 0.5) / (total + 1)
    return (
        <div className="wordgame-progress">
            <p className="visually-hidden" role="status">
                {wordGame.progress.replace('{completed}', String(completed)).replace('{total}', String(total))}
            </p>
            <div className="wordgame-pond" aria-hidden="true">
                <div className="wordgame-frog" style={{ left: `${frogPosition}%` }}>
                    <WordGameMascot key={completed} className={completed > 0 ? 'wordgame-hop' : undefined} variant="speech" />
                </div>
                {Array.from({ length: total + 1 }, (_, index) => (
                    <span key={index} className="wordgame-lily" data-done={index > 0 && index <= completed} />
                ))}
            </div>
        </div>
    )
}

export function WordGameMascot({ className, variant = 'cards' }: {
    className?: string
    variant?: 'cards' | 'speech'
}) {
    const speech = variant === 'speech'
    return (
        <svg className={className} viewBox={speech ? "45 113 917 851" : "56 68 837 911"} aria-hidden="true" focusable="false">
            <image href={publicAsset(speech ? '/img/speechnobubble.png' : '/img/pastelfrog3.png')} width="1024" height="1024" />
        </svg>
    )
}

const wordGameIcons = {
    listen: 'M11 5 6 9H3v6h3l5 4V5ZM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
    picture: 'M3 4h18v16H3zM3 17l5-5 4 4 3-3 6 6M16 9h.01',
    next: 'M4 12h15m-6-6 6 6-6 6',
    hint: 'M9 18h6m-5 4h4m-2-20a6 6 0 0 0-4 10.5c1 1 1 2.5 1 3.5h6c0-1 0-2.5 1-3.5A6 6 0 0 0 12 2Z',
}

export function WordGameIcon({ type }: { type: keyof typeof wordGameIcons }) {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <path d={wordGameIcons[type]} />
        </svg>
    )
}

export function WordGamePicture({ card, label, onLoad, onError }: {
    card: WordGameCard
    label?: string
    onLoad?: () => void
    onError?: () => void
}) {
    return (
        <svg viewBox={card.viewBox} role={label ? 'img' : undefined} aria-label={label} aria-hidden={!label}>
            <image href={publicAsset(wordGameSprite)} width="1344" height="756"
                onLoad={onLoad} onError={onError} />
        </svg>
    )
}
