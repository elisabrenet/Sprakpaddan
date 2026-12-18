import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import ChildProfiles from './ChildProfiles'
import ParentPanelGate from './ParentPanelGate'
import type { ChildProfile } from './profileTypes'
import { useTranslations, apiFeedback, type FeedbackState } from '../i18n'

type ParentUser = { id: number; email: string }
type AuthResponse = { user: ParentUser | null; error?: string }

type ParentAccountProps = {
    onSelectProfile: (profile: ChildProfile) => void
    onSessionEnded: () => void
    onAuthenticated: () => void
    onProfileDeleted: (id: number) => void
}

function ParentAccount({ onSelectProfile, onSessionEnded, onAuthenticated, onProfileDeleted }: ParentAccountProps) {
    const { buttons, account, feedback } = useTranslations()
    const [user, setUser] = useState<ParentUser | null>(null)
    const [loading, setLoading] = useState(true)
    const [retry, setRetry] = useState(0)
    const [registering, setRegistering] = useState(false)
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [confirmation, setConfirmation] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<FeedbackState>('')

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
                    setError('accountUnavailable')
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
            setError('passwordMismatch')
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
                setError(apiFeedback(data.error, registering ? 'registerFailed' : 'loginFailed'))
                return
            }
            setUser(data.user)
            if (!registering && data.user) onAuthenticated()
        } catch {
            setError('accountUnavailable')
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
            setError('logoutFailed')
        } finally {
            setBusy(false)
        }
    }

    if (loading) return <p role="status">{account.loading}</p>

    if (user) {
        return (
            <ParentPanelGate key={user.id} onSessionExpired={sessionEnded}
                onLogout={logout} loggingOut={busy} accountError={error}>
            <ChildProfiles onSelectProfile={onSelectProfile} onSessionExpired={sessionEnded} onProfileDeleted={onProfileDeleted}
                parentEmail={user.email} onLogout={logout} loggingOut={busy} accountError={error} />
            </ParentPanelGate>
        )
    }

    return (
        <section className="account-card">
            <h2>{registering ? account.createParent : buttons.signIn}</h2>
            <form className="account-form" onSubmit={submit}>
                <label>
                    {account.email}
                    <input type="email" name="email" autoComplete="username" required
                        maxLength={254} value={email} disabled={busy}
                        onChange={(event) => setEmail(event.target.value)} />
                </label>
                <div className="password-field">
                    <div className="password-label">
                        <label htmlFor="account-password">{account.password}</label>
                        <span className="password-help">
                            <button type="button" className="password-help-icon"
                                aria-label={buttons.passwordInfo} aria-describedby="password-hint">!</button>
                            <span id="password-hint" className="password-tooltip" role="tooltip">
                                {account.passwordHint}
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
                        {account.repeatPassword}
                        <input type="password" name="confirmation" autoComplete="new-password" required
                            minLength={8} maxLength={128} value={confirmation} disabled={busy}
                            onChange={(event) => setConfirmation(event.target.value)} />
                    </label>
                )}
                <button type="submit" className="exercise-button" disabled={busy}>
                    {busy ? buttons.wait : registering ? buttons.createAccount : buttons.signIn}
                </button>
            </form>
            <button type="button" className="account-mode-button" disabled={busy} onClick={() => {
                setRegistering(!registering)
                setPassword('')
                setConfirmation('')
                setError('')
            }}>
                {registering ? buttons.switchToSignIn : buttons.switchToRegistration}
            </button>
            {error && (
                <div>
                    <p role="alert">{feedback[error]}</p>
                    <button type="button" className="account-mode-button" disabled={busy} onClick={() => {
                        setError('')
                        setLoading(true)
                        setRetry((value) => value + 1)
                    }}>{buttons.retry}</button>
                </div>
            )}
        </section>
    )
}

export default ParentAccount
