import { useParentPanelFetch } from './parentPanelContext'
import { useEffect, useState } from 'react'
import { useTranslations, type FeedbackState } from '../i18n'

type Progress = {
    total: number
    uniqueExercises: number
    recent: { id: number; text: string; completedAt: string; exerciseType: string;
        readingAttempts: number | null; wordgameAttempts: number | null }[]
}
type ChildProgressProps = {
    childId: number
    nickname: string
    onSessionExpired: () => void
}

function ChildProgress({ childId, nickname, onSessionExpired }: ChildProgressProps) {
    const { buttons, feedback, home, locale, progress: ui } = useTranslations()
    const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
    const panelFetch = useParentPanelFetch()
    const [progress, setProgress] = useState<Progress | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<FeedbackState>('')
    const [retry, setRetry] = useState(0)

    useEffect(() => {
        const controller = new AbortController()
        async function loadProgress() {
            try {
                const response = await panelFetch(`/api/children/${childId}/completions`, {
                    signal: controller.signal, cache: 'no-store',
                })
                if (response.status === 401) {
                    if (!controller.signal.aborted) onSessionExpired()
                    return
                }
                if (!response.ok) throw new Error()
                const data: Progress = await response.json()
                if (!controller.signal.aborted) setProgress(data)
            } catch {
                if (!controller.signal.aborted) setError('progressLoad')
            } finally {
                if (!controller.signal.aborted) setLoading(false)
            }
        }
        loadProgress()
        return () => controller.abort()
    }, [childId, onSessionExpired, retry, panelFetch])

    return (
        <div className="child-progress" id={`child-progress-${childId}`}>
            <h3>{ui.title.replace('{name}', () => nickname)}</h3>
            {loading ? <p role="status">{ui.loading}</p> : error ? (
                <>
                    <p role="alert">{feedback[error]}</p>
                    <button type="button" className="exercise-button" onClick={() => {
                        setError('')
                        setLoading(true)
                        setRetry((value) => value + 1)
                    }}>{buttons.retry}</button>
                </>
            ) : progress && (
                <>
                    <dl className="progress-summary">
                        <div><dt>{ui.total}</dt><dd>{progress.total}</dd></div>
                        <div><dt>{ui.unique}</dt><dd>{progress.uniqueExercises}</dd></div>
                    </dl>
                    {progress.total === 0 ? <p>{ui.empty}</p> : (
                        <>
                            <h4>{ui.recent}</h4>
                            <ol className="progress-history" role="list">
                                {progress.recent.map((completion) => {
                                    const reading = completion.exerciseType === 'reading'
                                    const wordGame = completion.exerciseType === 'word_game'
                                    const type = reading ? home.reading : wordGame ? home.wordGame : home.pronunciation
                                    const attempts = reading ? completion.readingAttempts
                                        : wordGame ? completion.wordgameAttempts : null
                                    return (
                                        <li key={completion.id}>
                                            <div className="progress-entry-header">
                                                <span className="progress-kind">{type}</span>
                                                <time dateTime={completion.completedAt}>
                                                    {dateFormat.format(new Date(completion.completedAt))}
                                                </time>
                                            </div>
                                            <p lang="sv">{completion.text}</p>
                                            {attempts !== null && (
                                                <small>{attempts === 1 ? ui.correctOne
                                                    : ui.correctAttempts.replace('{count}', String(attempts))}</small>
                                            )}
                                        </li>
                                    )
                                })}
                            </ol>
                        </>
                    )}
                </>
            )}
        </div>
    )
}

export default ChildProgress
