import { useRef, useState } from 'react'

type ExerciseCompletionProps = {
    childId: number
    exerciseId: number
    onSavingChange: (saving: boolean) => void
    onProfileUnavailable: () => void
}

function ExerciseCompletion({ childId, exerciseId, onSavingChange, onProfileUnavailable }: ExerciseCompletionProps) {
    const requestId = useRef<string | null>(null)
    const [saving, setSaving] = useState(false)
    const [saved, setSaved] = useState(false)
    const [error, setError] = useState('')

    async function saveCompletion() {
        if (saving || saved) return
        setSaving(true)
        onSavingChange(true)
        setError('')
        try {
            requestId.current ??= crypto.randomUUID()
            const response = await fetch(`/api/children/${childId}/completions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ exerciseId, requestId: requestId.current }),
                signal: AbortSignal.timeout(15000),
            })
            if (response.status === 401 || response.status === 404) {
                onProfileUnavailable()
                return
            }
            const data: { error?: string } = await response.json()
            if (!response.ok) {
                setError(data.error ?? 'Övningen kunde inte sparas. Försök igen.')
                return
            }
            setSaved(true)
        } catch {
            setError('Övningen kunde inte sparas. Klicka på Jag har övat för att försöka igen.')
        } finally {
            setSaving(false)
            onSavingChange(false)
        }
    }

    return (
        <div>
            <button type="button" className="exercise-button" onClick={saveCompletion} disabled={saving || saved}>
                {saving ? 'Sparar…' : saved ? 'Övningen sparad' : 'Jag har övat'}
            </button>
            {saved && <p role="status">Sparat till din profil.</p>}
            {error && <p role="alert">{error}</p>}
        </div>
    )
}

export default ExerciseCompletion
