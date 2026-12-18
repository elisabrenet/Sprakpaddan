import { useParentPanelFetch } from './parentPanelContext'
import { useEffect, useState } from 'react'
import { useTranslations, type FeedbackState } from '../i18n'

type Props = {
    childId: number
    nickname: string
    onSessionExpired: () => void
    onSavingChange: (saving: boolean) => void
}

function ReadingLevelSettings({ childId, nickname, onSessionExpired, onSavingChange }: Props) {
    const { buttons, feedback, readingLevel } = useTranslations()
    const panelFetch = useParentPanelFetch()
    const [difficulty, setDifficulty] = useState(1)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<FeedbackState>('')
    const [message, setMessage] = useState<FeedbackState>('')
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
                if (!controller.signal.aborted) setError('readingLevelLoad')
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
            setMessage('readingLevelSaved')
        } catch {
            setError('readingLevelSave')
        } finally {
            setSaving(false)
            onSavingChange(false)
        }
    }

    return (
        <div className="training-settings" id={`reading-level-${childId}`}>
            <h3>{readingLevel.title.replace('{name}', () => nickname)}</h3>
            {loading ? <p role="status">{readingLevel.loading}</p> : (
                <>
                    {error && !message && <p role="alert">{feedback[error]}</p>}
                    {error === 'readingLevelLoad' ? (
                        <button className="exercise-button" type="button" onClick={() => {
                            setError(''); setLoading(true); setRetry((value) => value + 1)
                        }}>{buttons.retry}</button>
                    ) : (
                        <form className="training-settings-form" onSubmit={(event) => { event.preventDefault(); save() }}>
                            <fieldset disabled={saving}>
                                <legend>{readingLevel.choose}</legend>
                                {[1, 2].map((level) => (
                                    <label key={level} className="training-option">
                                        <input type="radio" name={`reading-level-${childId}`} value={level}
                                            checked={difficulty === level} onChange={() => {
                                                setDifficulty(level); setError(''); setMessage('')
                                            }} />
                                        {level === 1 ? readingLevel.levelOne : readingLevel.levelTwo}
                                    </label>
                                ))}
                            </fieldset>
                            <p>{readingLevel.info}</p>
                            <p>{readingLevel.audio}</p>
                            <div className="child-profile-actions parent-account-actions">
                                <button type="submit" className="exercise-button" disabled={saving}>
                                    {saving ? buttons.saving : buttons.saveReadingLevel}
                                </button>
                                {message && (
                                    <span role="status" aria-label={feedback[message]}>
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
