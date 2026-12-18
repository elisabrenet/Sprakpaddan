import { useParentPanelFetch } from './parentPanelContext'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslations, apiFeedback, soundSymbol, type FeedbackState } from '../i18n'

type Category = { id: number; code: string; name: string }
type TrainingSettings = { allCategories: boolean; categoryCodes: string[]; categories: Category[] }
type ChildTrainingSettingsProps = {
    childId: number
    nickname: string
    onSessionExpired: () => void
    onSavingChange: (saving: boolean) => void
}

function ChildTrainingSettings({ childId, nickname, onSessionExpired, onSavingChange }: ChildTrainingSettingsProps) {
    const { buttons, feedback, pronunciationCategories, training } = useTranslations()
    const panelFetch = useParentPanelFetch()
    const [categories, setCategories] = useState<Category[]>([])
    const [allCategories, setAllCategories] = useState(true)
    const [selected, setSelected] = useState<string[]>([])
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState<FeedbackState>('')
    const [retry, setRetry] = useState(0)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<FeedbackState>('')
    const [message, setMessage] = useState<FeedbackState>('')

    useEffect(() => {
        const controller = new AbortController()
        async function loadSettings() {
            try {
                const response = await panelFetch(`/api/children/${childId}/training`, {
                    signal: controller.signal, cache: 'no-store',
                })
                if (response.status === 401) {
                    if (!controller.signal.aborted) onSessionExpired()
                    return
                }
                if (!response.ok) throw new Error()
                const data: TrainingSettings = await response.json()
                if (!controller.signal.aborted) {
                    setCategories(data.categories)
                    setAllCategories(data.allCategories)
                    setSelected(data.categoryCodes)
                }
            } catch {
                if (!controller.signal.aborted) setLoadError('trainingLoad')
            } finally {
                if (!controller.signal.aborted) setLoading(false)
            }
        }
        loadSettings()
        return () => controller.abort()
    }, [childId, onSessionExpired, retry, panelFetch])

    function clearFeedback() {
        setError('')
        setMessage('')
    }

    async function saveSettings(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setSaving(true)
        onSavingChange(true)
        clearFeedback()
        try {
            const response = await panelFetch(`/api/children/${childId}/training`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ allCategories, categoryCodes: allCategories ? [] : selected }),
                signal: AbortSignal.timeout(15000),
            })
            if (response.status === 401) {
                onSessionExpired()
                return
            }
            const data: TrainingSettings & { error?: string } = await response.json()
            if (!response.ok) {
                setError(apiFeedback(data.error, 'trainingSave'))
                return
            }
            setAllCategories(data.allCategories)
            setSelected(data.categoryCodes)
            setMessage('trainingSaved')
        } catch {
            setError('trainingSaveRetry')
        } finally {
            setSaving(false)
            onSavingChange(false)
        }
    }

    return (
        <div className="training-settings" id={`child-training-${childId}`}>
            <h3>{training.title.replace('{name}', () => nickname)}</h3>
            {loading ? <p role="status">{training.loading}</p> : loadError ? (
                <>
                    <p role="alert">{feedback[loadError]}</p>
                    <button type="button" className="exercise-button" onClick={() => {
                        setLoadError('')
                        setLoading(true)
                        setRetry((value) => value + 1)
                    }}>{buttons.retry}</button>
                </>
            ) : (
                <form className="training-settings-form" onSubmit={saveSettings}>
                    <p>{training.mixedInfo}</p>
                    <fieldset disabled={saving}>
                        <legend>{training.choose}</legend>
                        <label className="training-option">
                            <input type="radio" name="training-scope" checked={allCategories}
                                onChange={() => { setAllCategories(true); clearFeedback() }} />
                            {training.all}
                        </label>
                        <label className="training-option">
                            <input type="radio" name="training-scope" checked={!allCategories}
                                onChange={() => { setAllCategories(false); clearFeedback() }} />
                            {training.select}
                        </label>
                    </fieldset>
                    {!allCategories && (
                        <fieldset disabled={saving}>
                            <legend>{training.categories}</legend>
                            <div className="training-checkboxes">
                                {categories.map((category) => (
                                    <label key={category.id} className="training-option">
                                        <input type="checkbox" checked={selected.includes(category.code)}
                                            onChange={(event) => {
                                                const checked = event.target.checked
                                                setSelected((current) => checked
                                                    ? [...current, category.code]
                                                    : current.filter((code) => code !== category.code))
                                                clearFeedback()
                                            }} />
                                        {pronunciationCategories.soundName.replace('{symbol}', () => soundSymbol(category.name))}
                                    </label>
                                ))}
                            </div>
                            <div className="child-profile-actions">
                                <button type="button" className="account-mode-button"
                                    onClick={() => { setSelected(categories.map((category) => category.code)); clearFeedback() }}>
                                    {buttons.selectAll}
                                </button>
                                <button type="button" className="account-mode-button"
                                    onClick={() => { setSelected([]); clearFeedback() }}>{buttons.clearSelection}</button>
                            </div>
                        </fieldset>
                    )}
                    {!allCategories && selected.length === 0 && <p>{training.atLeastOne}</p>}
                    <button type="submit" className="exercise-button" disabled={saving || (!allCategories && selected.length === 0)}>
                        {saving ? buttons.saving : buttons.savePracticeSounds}
                    </button>
                    {error && <p role="alert">{feedback[error]}</p>}
                    {message && <p role="status">{feedback[message]}</p>}
                </form>
            )}
        </div>
    )
}

export default ChildTrainingSettings
