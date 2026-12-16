import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import ChildProfiles from './ChildProfiles'
import ParentPanelGate from './ParentPanelGate'
import type { SelectedChild } from './profileTypes'

type ParentUser = { id: number; email: string }
type AuthResponse = { user: ParentUser | null; error?: string }

type ParentAccountProps = {
    onSelectProfile: (profile: SelectedChild) => void
    onSessionEnded: () => void
    onChooseProfile: () => void
    onAuthenticated: () => void
    onProfileDeleted: (id: number) => void
}

function ParentAccount({ onSelectProfile, onSessionEnded, onChooseProfile, onAuthenticated, onProfileDeleted }: ParentAccountProps) {
    const [user, setUser] = useState<ParentUser | null>(null)
    const [loading, setLoading] = useState(true)
    const [retry, setRetry] = useState(0)
    const [registering, setRegistering] = useState(false)
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [confirmation, setConfirmation] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')

    const sessionEnded = useCallback(() => {
        setUser(null)
        onSessionEnded()
    }, [onSessionEnded])

    useEffect(() => {
        const controller = new AbortController()

        async function loadAccount() {
            try {
                const response = await fetch('/api/auth/me', {
                    signal: controller.signal,
                    cache: 'no-store',
                })
                if (!response.ok) throw new Error()
                const data: AuthResponse = await response.json()
                if (!controller.signal.aborted) {
                    setUser(data.user)
                    if (!data.user) onSessionEnded()
                }
            } catch {
                if (!controller.signal.aborted) {
                    setError('Kontotjänsten kunde inte nås. Försök igen.')
                }
            } finally {
                if (!controller.signal.aborted) setLoading(false)
            }
        }

        loadAccount()
        return () => controller.abort()
    }, [retry, onSessionEnded])

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError('')
        if (registering && password !== confirmation) {
            setError('Lösenorden stämmer inte överens.')
            return
        }
        setBusy(true)
        try {
            const response = await fetch(`/api/auth/${registering ? 'register' : 'login'}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password }),
            })
            const data: AuthResponse = await response.json()
            if (!response.ok) {
                setError(data.error ?? 'Inloggningen misslyckades.')
                return
            }
            setUser(data.user)
            if (!registering && data.user) onAuthenticated()
        } catch {
            setError('Kontotjänsten kunde inte nås. Försök igen.')
        } finally {
            setPassword('')
            setConfirmation('')
            setBusy(false)
        }
    }

    async function logout() {
        setBusy(true)
        setError('')
        try {
            const response = await fetch('/api/auth/logout', { method: 'POST' })
            if (!response.ok) throw new Error()
            sessionEnded()
        } catch {
            setError('Du kunde inte loggas ut. Försök igen.')
        } finally {
            setBusy(false)
        }
    }

    if (loading) return <p role="status">Hämtar konto…</p>

    if (user) {
        return (
            <ParentPanelGate key={user.id} onSessionExpired={sessionEnded}
                onLogout={logout} loggingOut={busy} accountError={error}>
            <ChildProfiles onSelectProfile={onSelectProfile} onSessionExpired={sessionEnded} onProfileDeleted={onProfileDeleted}
                onChooseProfile={onChooseProfile}
                parentEmail={user.email} onLogout={logout} loggingOut={busy} accountError={error} />
            </ParentPanelGate>
        )
    }

    return (
        <section className="account-card">
            <h2>{registering ? 'Skapa vuxenkonto' : 'Logga in'}</h2>
            <form className="account-form" onSubmit={submit}>
                <label>
                    E-postadress
                    <input type="email" name="email" autoComplete="username" required
                        maxLength={254} value={email} disabled={busy}
                        onChange={(event) => setEmail(event.target.value)} />
                </label>
                <div className="password-field">
                    <div className="password-label">
                        <label htmlFor="account-password">Lösenord</label>
                        <span className="password-help">
                            <button type="button" className="password-help-icon"
                                aria-label="Information om lösenord" aria-describedby="password-hint">!</button>
                            <span id="password-hint" className="password-tooltip" role="tooltip">
                                Använd minst åtta tecken.
                            </span>
                        </span>
                    </div>
                    <input id="account-password" type="password" name="password" required minLength={8} maxLength={128}
                        autoComplete={registering ? 'new-password' : 'current-password'}
                        aria-describedby="password-hint" value={password} disabled={busy}
                        onChange={(event) => setPassword(event.target.value)} />
                </div>
                {registering && (
                    <label>
                        Upprepa lösenordet
                        <input type="password" name="confirmation" autoComplete="new-password" required
                            minLength={8} maxLength={128} value={confirmation} disabled={busy}
                            onChange={(event) => setConfirmation(event.target.value)} />
                    </label>
                )}
                <button type="submit" className="exercise-button" disabled={busy}>
                    {busy ? 'Vänta…' : registering ? 'Skapa konto' : 'Logga in'}
                </button>
            </form>
            <button type="button" className="account-mode-button" disabled={busy} onClick={() => {
                setRegistering(!registering)
                setPassword('')
                setConfirmation('')
                setError('')
            }}>
                {registering ? 'Har du redan ett konto? Logga in' : 'Har du inget konto? Skapa konto'}
            </button>
            {error && (
                <div>
                    <p role="alert">{error}</p>
                    <button type="button" className="account-mode-button" disabled={busy} onClick={() => {
                        setError('')
                        setLoading(true)
                        setRetry((value) => value + 1)
                    }}>Försök igen</button>
                </div>
            )}
        </section>
    )
}

export default ParentAccount
