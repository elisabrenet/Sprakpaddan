import { useParentPanelFetch } from './parentPanelContext'
import { useEffect, useState } from 'react'

type Props = {
    childId: number
    nickname: string
    onSessionExpired: () => void
    onSavingChange: (saving: boolean) => void
}

function ReadingLevelSettings({ childId, nickname, onSessionExpired, onSavingChange }: Props) {
    const panelFetch = useParentPanelFetch()
    const [difficulty, setDifficulty] = useState(1)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')
    const [retry, setRetry] = useState(0)

    useEffect(() => {
        const controller = new AbortController()
        async function load() {
            try {
                const response = await panelFetch(`/api/children/${childId}/reading-settings`, { signal: controller.signal, cache: 'no-store' })
                if (response.status === 401) { onSessionExpired(); return }
                if (!response.ok) throw new Error()
                const data: { difficulty: number } = await response.json()
                if (!controller.signal.aborted) setDifficulty(data.difficulty)
            } catch {
                if (!controller.signal.aborted) setError('Läsnivån kunde inte hämtas.')
            } finally {
                if (!controller.signal.aborted) setLoading(false)
            }
        }
        load()
        return () => controller.abort()
    }, [childId, onSessionExpired, retry, panelFetch])

    async function save() {
        setSaving(true)
        onSavingChange(true)
        setError('')
        setMessage('')
        try {
            const response = await panelFetch(`/api/children/${childId}/reading-settings`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ difficulty }), signal: AbortSignal.timeout(15000),
            })
            if (response.status === 401) { onSessionExpired(); return }
            if (!response.ok) throw new Error()
            setMessage('Läsnivån har sparats.')
        } catch {
            setError('Läsnivån kunde inte sparas. Försök igen.')
        } finally {
            setSaving(false)
            onSavingChange(false)
        }
    }

    return (
        <div className="training-settings" id={`reading-level-${childId}`}>
            <h3>Läsnivå för {nickname}</h3>
            {loading ? <p role="status">Hämtar läsnivå…</p> : (
                <>
                    {error && !message && <p role="alert">{error}</p>}
                    {error.startsWith('Läsnivån kunde inte hämtas') ? (
                        <button className="exercise-button" type="button" onClick={() => {
                            setError(''); setLoading(true); setRetry((value) => value + 1)
                        }}>Försök igen</button>
                    ) : (
                        <form className="training-settings-form" onSubmit={(event) => { event.preventDefault(); save() }}>
                            <fieldset disabled={saving}>
                                <legend>Välj svårighetsgrad för lästräningen</legend>
                                {[1, 2].map((level) => (
                                    <label key={level} className="training-option">
                                        <input type="radio" name={`reading-level-${childId}`} value={level}
                                            checked={difficulty === level} onChange={() => {
                                                setDifficulty(level); setError(''); setMessage('')
                                            }} />
                                        {level === 1 ? 'Nivå 1 – en kort mening' : 'Nivå 2 – två–tre meningar'}
                                    </label>
                                ))}
                            </fieldset>
                            <p>Valet gäller lästräningen. Båda nivåerna har tre svarsalternativ och följer de valda träningsljuden.</p>
                            <p>Nivå 2 har längre texter med ljudstöd.</p>
                            <div className="child-profile-actions parent-account-actions">
                                <button type="submit" className="exercise-button" disabled={saving}>
                                    {saving ? 'Sparar…' : 'Spara läsnivå'}
                                </button>
                                {message && (
                                    <span role="status" aria-label={message}>
                                        <svg className="answer-icon answer-icon-correct" viewBox="0 0 24 24"
                                            fill="none" stroke="currentColor" strokeWidth="3"
                                            strokeLinecap="round" aria-hidden="true">
                                            <path d="m5 12 4 4L19 6" />
                                        </svg>
                                    </span>
                                )}
                            </div>
                        </form>
                    )}
                </>
            )}
        </div>
    )
}

export default ReadingLevelSettings
