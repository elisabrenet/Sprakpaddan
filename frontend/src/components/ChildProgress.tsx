import { useParentPanelFetch } from './parentPanelContext'
import { useEffect, useState } from 'react'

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

const dateFormat = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'short' })

function ChildProgress({ childId, nickname, onSessionExpired }: ChildProgressProps) {
    const panelFetch = useParentPanelFetch()
    const [progress, setProgress] = useState<Progress | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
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
                if (!controller.signal.aborted) setError('Framstegen kunde inte hämtas.')
            } finally {
                if (!controller.signal.aborted) setLoading(false)
            }
        }
        loadProgress()
        return () => controller.abort()
    }, [childId, onSessionExpired, retry, panelFetch])

    return (
        <div className="child-progress" id={`child-progress-${childId}`}>
            <h3>Framsteg för {nickname}</h3>
            {loading ? <p role="status">Hämtar framsteg…</p> : error ? (
                <>
                    <p role="alert">{error}</p>
                    <button type="button" className="exercise-button" onClick={() => {
                        setError('')
                        setLoading(true)
                        setRetry((value) => value + 1)
                    }}>Försök igen</button>
                </>
            ) : progress && (
                <>
                    <p>Här visas övade uttalsmeningar samt läsövningar och bildord som barnet har besvarat rätt.</p>
                    <dl className="progress-summary">
                        <div><dt>Övningstillfällen</dt><dd>{progress.total}</dd></div>
                        <div><dt>Olika övningar</dt><dd>{progress.uniqueExercises}</dd></div>
                    </dl>
                    {progress.total === 0 ? <p>Inga sparade övningar ännu.</p> : (
                        <>
                            <h4>Senaste övningarna</h4>
                            <ol className="progress-history">
                                {progress.recent.map((completion) => (
                                    <li key={completion.id}>
                                        <span>{completion.text}</span>{' '}
                                        <span className="progress-kind">
                                            {completion.exerciseType === 'reading'
                                                ? `Lästräning – rätt efter ${completion.readingAttempts} försök`
                                                : completion.exerciseType === 'word_game'
                                                ? `Ordspel – rätt efter ${completion.wordgameAttempts} försök`
                                                : 'Uttalsträning – registrerad övning'}
                                        </span>
                                        <time dateTime={completion.completedAt}>
                                            {dateFormat.format(new Date(completion.completedAt))}
                                        </time>
                                    </li>
                                ))}
                            </ol>
                        </>
                    )}
                </>
            )}
        </div>
    )
}

export default ChildProgress
