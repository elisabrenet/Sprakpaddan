import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { ParentPanelContext } from './parentPanelContext'
import { useTranslations, apiFeedback, type FeedbackState } from '../i18n'

type Props = {
    children: ReactNode
    onSessionExpired: () => void
    onLogout: () => Promise<void>
    loggingOut: boolean
    accountError: FeedbackState
}

function ParentPanelGate({ children, onSessionExpired, onLogout, loggingOut, accountError }: Props) {
    const { buttons, feedback, parentCode } = useTranslations()
    const [configured, setConfigured] = useState<boolean | null>(null)
    const [reset, setReset] = useState(false)
    const [token, setToken] = useState<string | null>(null)
    const [code, setCode] = useState('')
    const [confirmation, setConfirmation] = useState('')
    const [password, setPassword] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<FeedbackState>('')
    const [retry, setRetry] = useState(0)
    const setup = configured === false || reset

    useEffect(() => {
        const controller = new AbortController()
        async function load() {
            try {
                const response = await fetch('/api/parent-panel', { signal: controller.signal, cache: 'no-store' })
                if (response.status === 401) { onSessionExpired(); return }
                if (!response.ok) throw new Error()
                const data: { configured: boolean } = await response.json()
                if (!controller.signal.aborted) setConfigured(data.configured)
            } catch {
                if (!controller.signal.aborted) setError('parentCodeLoad')
            }
        }
        load()
        return () => controller.abort()
    }, [onSessionExpired, retry])

    useEffect(() => {
        if (!token) return
        return () => {
            void fetch('/api/parent-panel/lock', { method: 'POST', headers: { 'X-Parent-Unlock': token }, keepalive: true }).catch(() => {})
        }
    }, [token])

    const panelFetch: typeof fetch = useCallback(async (input, init) => {
        const headers = new Headers(init?.headers)
        if (token) headers.set('X-Parent-Unlock', token)
        const response = await fetch(input, { ...init, headers })
        if (response.status === 401) onSessionExpired()
        if (response.status === 403) {
            const data = await response.clone().json().catch(() => null)
            if (data?.code === 'PARENT_LOCKED') {
                setToken(null)
                setError('enterCodeAgain')
            }
        }
        return response
    }, [token, onSessionExpired])

    async function unlock() {
        setError('')
        if (setup && code !== confirmation) { setError('codeMismatch'); return }
        setBusy(true)
        try {
            const response = await fetch('/api/parent-panel/unlock', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code, setup, ...(reset ? { password } : {}) }), signal: AbortSignal.timeout(15000),
            })
            if (response.status === 401) { onSessionExpired(); return }
            const data: { token: string; error?: string } = await response.json()
            if (!response.ok) { setError(apiFeedback(data.error, 'codeCheck')); return }
            setConfigured(true)
            setReset(false)
            setToken(data.token)
        } catch { setError('codeCheckRetry') }
        finally { setCode(''); setConfirmation(''); setPassword(''); setBusy(false) }
    }

    if (token) return <ParentPanelContext.Provider value={panelFetch}>{children}</ParentPanelContext.Provider>
    return (
        <section className="parent-code-card">
            {configured === null ? error ? (
                <>
                    <p role="alert">{feedback[error]}</p>
                    <button className="exercise-button" type="button" onClick={() => { setError(''); setRetry((value) => value + 1) }}>{buttons.retry}</button>
                </>
            ) : <p role="status">{parentCode.loading}</p> : (
                <>
                    <h2 id="parent-code-title">{setup ? parentCode.choose : parentCode.enter}</h2>
                    <p id="parent-code-help" className="parent-code-help">
                        {setup ? parentCode.chooseHelp : parentCode.enterHelp}
                    </p>
                    <form className="account-form" onSubmit={(event) => { event.preventDefault(); void unlock() }}>
                        <input type="password" aria-labelledby="parent-code-title" aria-describedby="parent-code-help"
                            autoComplete={setup ? 'new-password' : 'off'} required minLength={4} maxLength={64}
                            value={code} disabled={busy} onChange={(event) => setCode(event.target.value)} />
                        {setup && <>
                            <label>{parentCode.repeat}
                                <input type="password" autoComplete="new-password" required minLength={4} maxLength={64}
                                    value={confirmation} disabled={busy} onChange={(event) => setConfirmation(event.target.value)} />
                            </label>
                            {reset && <label>{parentCode.password}
                                <input type="password" autoComplete="current-password" required maxLength={128}
                                    value={password} disabled={busy} onChange={(event) => setPassword(event.target.value)} />
                            </label>}
                        </>}
                        <button className="exercise-button" type="submit" disabled={busy}>
                            {busy ? buttons.wait : setup ? buttons.saveParentCode : buttons.openSettings}
                        </button>
                    </form>
                    {error && <p role="alert">{feedback[error]}</p>}
                </>
            )}
            <div className="parent-code-actions">
                {configured && <button className="account-mode-button" type="button" disabled={busy}
                    onClick={() => { setReset(!reset); setCode(''); setConfirmation(''); setPassword(''); setError('') }}>
                    {reset ? buttons.backToCodeEntry : buttons.forgotParentCode}
                </button>}
                <button type="button" className="account-mode-button" disabled={busy || loggingOut}
                    onClick={() => void onLogout()}>
                    {loggingOut ? buttons.signingOut : buttons.signOut}
                </button>
            </div>
            {accountError && <p role="alert">{feedback[accountError]}</p>}
        </section>
    )
}

export default ParentPanelGate
