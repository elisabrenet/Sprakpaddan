import type { Avatar, ChildProfile, SelectedChild } from './profileTypes'
import { useParentPanelFetch } from './parentPanelContext'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import ChildProgress from './ChildProgress'
import ChildTrainingSettings from './ChildTrainingSettings'
import ReadingLevelSettings from './ReadingLevelSettings'
import ProfileAvatar from './ProfileAvatar'

type ProfilePanel = { profileId: number; view: 'progress' | 'training' | 'reading' }
type ChildProfilesProps = {
    onSelectProfile: (profile: SelectedChild) => void
    onChooseProfile: () => void
    onSessionExpired: () => void
    parentEmail: string
    onLogout: () => void
    loggingOut: boolean
    accountError: string
    onProfileDeleted: (id: number) => void
}

function ChildProfiles({ onSelectProfile, onChooseProfile, onSessionExpired, parentEmail, onLogout, loggingOut, accountError, onProfileDeleted }: ChildProfilesProps) {
    const panelFetch = useParentPanelFetch()
    const [profiles, setProfiles] = useState<ChildProfile[]>([])
    const [avatars, setAvatars] = useState<Avatar[]>([])
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [retry, setRetry] = useState(0)
    const [editing, setEditing] = useState<number | null>(null)
    const [formOpen, setFormOpen] = useState(false)
    const [nickname, setNickname] = useState('')
    const [avatarCode, setAvatarCode] = useState('frog')
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')
    const [panel, setPanel] = useState<ProfilePanel | null>(null)
    const [savingTraining, setSavingTraining] = useState(false)
    const [savingReading, setSavingReading] = useState(false)
    const [deleteTarget, setDeleteTarget] = useState<ChildProfile | null>(null)
    const [deleting, setDeleting] = useState(false)
    const [deleteError, setDeleteError] = useState('')
    const busyWithProfile = saving || savingTraining || savingReading || deleting
    const deleteDialog = useRef<HTMLDialogElement>(null)
    const nicknameInput = useRef<HTMLInputElement>(null)
    const addProfileButton = useRef<HTMLButtonElement>(null)
    const wasFormOpen = useRef(false)

    useEffect(() => {
        if (deleteTarget) deleteDialog.current?.showModal()
    }, [deleteTarget])

    useEffect(() => {
        if (formOpen) nicknameInput.current?.focus()
        else if (wasFormOpen.current) addProfileButton.current?.focus()
        wasFormOpen.current = formOpen
    }, [formOpen, editing])

    useEffect(() => {
        const controller = new AbortController()
        async function loadProfiles() {
            try {
                const response = await panelFetch('/api/children', { signal: controller.signal, cache: 'no-store' })
                if (response.status === 401) {
                    if (!controller.signal.aborted) onSessionExpired()
                    return
                }
                if (!response.ok) throw new Error()
                const data: { profiles: ChildProfile[]; avatars: Avatar[] } = await response.json()
                if (!controller.signal.aborted) {
                    setProfiles(data.profiles)
                    setAvatars(data.avatars)
                }
            } catch {
                if (!controller.signal.aborted) setLoadError('Barnprofilerna kunde inte hämtas.')
            } finally {
                if (!controller.signal.aborted) setLoading(false)
            }
        }
        loadProfiles()
        return () => controller.abort()
    }, [onSessionExpired, retry, panelFetch])

    function togglePanel(profileId: number, view: ProfilePanel['view']) {
        setPanel((current) => current?.profileId === profileId && current.view === view
            ? null : { profileId, view })
    }

    function resetForm() {
        setFormOpen(false)
        setEditing(null)
        setNickname('')
        setAvatarCode('frog')
        setError('')
    }

    async function saveProfile(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setSaving(true)
        setError('')
        setMessage('')
        try {
            const response = await panelFetch(editing === null ? '/api/children' : `/api/children/${editing}`, {
                method: editing === null ? 'POST' : 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nickname, avatar: avatarCode }),
            })
            if (response.status === 401) {
                onSessionExpired()
                return
            }
            const data: { profile: ChildProfile; error?: string } = await response.json()
            if (!response.ok) {
                setError(data.error ?? 'Profilen kunde inte sparas.')
                return
            }
            setProfiles((current) => editing === null
                ? [...current, data.profile]
                : current.map((profile) => profile.id === editing ? data.profile : profile))
            setMessage(editing === null ? 'Barnprofilen har skapats.' : 'Barnprofilen har uppdaterats.')
            resetForm()
        } catch {
            setError('Profilen kunde inte sparas. Försök igen.')
        } finally {
            setSaving(false)
        }
    }

    async function deleteProfile() {
        if (!deleteTarget || deleting) return
        setDeleting(true)
        setDeleteError('')
        try {
            const response = await panelFetch(`/api/children/${deleteTarget.id}`, { method: 'DELETE' })
            if (response.status === 401) { onSessionExpired(); return }
            if (!response.ok) {
                const data = await response.json()
                setDeleteError(data.error ?? 'Profilen kunde inte tas bort.')
                return
            }
            setProfiles((current) => current.filter((profile) => profile.id !== deleteTarget.id))
            if (editing === deleteTarget.id) resetForm()
            if (panel?.profileId === deleteTarget.id) setPanel(null)
            onProfileDeleted(deleteTarget.id)
            setMessage('')
            deleteDialog.current?.close()
        } catch {
            setDeleteError('Profilen kunde inte tas bort. Försök igen.')
        } finally {
            setDeleting(false)
        }
    }

    return (
        <>
            <section className="parent-account-card">
                <h2>Ditt vuxenkonto</h2>
                <p className="parent-account-email">Inloggad som {parentEmail}</p>
                <div className="child-profile-actions parent-account-actions">
                    <button type="button" className="exercise-button" onClick={onLogout} disabled={loggingOut || busyWithProfile}>
                        {loggingOut ? 'Loggar ut…' : 'Logga ut'}
                    </button>
                    <button ref={addProfileButton} type="button" className="exercise-button"
                        disabled={busyWithProfile || loggingOut || loading || Boolean(loadError)}
                        aria-expanded={formOpen} aria-controls="child-profile-form"
                        onClick={() => {
                            if (formOpen) {
                                resetForm()
                                return
                            }
                            resetForm()
                            setMessage('')
                            setFormOpen(true)
                        }}>Lägg till barnprofil</button>
                    <button type="button" className="exercise-button" onClick={onChooseProfile}
                        disabled={busyWithProfile || loggingOut}>Till barnets profilval</button>
                </div>
                {accountError && <p role="alert">{accountError}</p>}
                {message && <p role="status">{message}</p>}
                {formOpen && (
                    <div id="child-profile-form" className="child-profile-form" aria-labelledby="child-profile-form-title">
                        <h3 id="child-profile-form-title">{editing === null ? 'Lägg till barnprofil' : 'Ändra barnprofil'}</h3>
                        <form className="account-form" onSubmit={saveProfile}>
                            <label>
                                Smeknamn
                                <input ref={nicknameInput} name="nickname" autoComplete="off" required
                                    maxLength={30} value={nickname} disabled={saving} aria-describedby="nickname-hint"
                                    onChange={(event) => setNickname(event.target.value)} />
                            </label>
                            <p id="nickname-hint">Det behöver inte vara barnets riktiga namn.</p>
                            <fieldset className="avatar-picker" disabled={saving}>
                                <legend>Välj avatar</legend>
                                <div className="avatar-options">
                                    {avatars.map((avatar) => (
                                        <label key={avatar.code}
                                            className={`avatar-option${avatarCode === avatar.code ? ' avatar-selected' : ''}`}>
                                            <input type="radio" name="avatar" value={avatar.code}
                                                checked={avatarCode === avatar.code}
                                                onChange={() => setAvatarCode(avatar.code)} />
                                            <ProfileAvatar code={avatar.code} />
                                            <span>{avatar.name}</span>
                                        </label>
                                    ))}
                                </div>
                            </fieldset>
                            <div className="child-profile-actions">
                                <button type="submit" className="exercise-button" disabled={saving}>
                                    {saving ? 'Sparar…' : editing === null ? 'Skapa barnprofil' : 'Spara ändringar'}
                                </button>
                            </div>
                        </form>
                        {error && <p role="alert">{error}</p>}
                    </div>
                )}
            </section>
            {loading ? <p role="status">Hämtar barnprofiler…</p> : loadError ? (
                <section className="parent-profiles-card">
                    <p role="alert">{loadError}</p>
                    <button type="button" className="exercise-button" onClick={() => {
                        setLoadError('')
                        setLoading(true)
                        setRetry((value) => value + 1)
                    }}>Försök igen</button>
                </section>
            ) : (
                <section className="parent-profiles-card">
                    <h2>Barnprofiler</h2>
                    {profiles.length === 0 && <p>Lägg till en profil för att välja vem som ska träna.</p>}
                    <ul className="child-profile-list">
                        {profiles.map((profile) => {
                            const avatar = avatars.find((item) => item.code === profile.avatar)
                            return (
                                <li key={profile.id} className={panel?.profileId === profile.id ? 'child-profile-expanded' : undefined}>
                                    <button type="button" className="profile-delete-button"
                                        aria-label={`Ta bort profil ${profile.nickname}`} title={`Ta bort profil ${profile.nickname}`}
                                        disabled={busyWithProfile || loggingOut}
                                        onClick={() => { setDeleteError(''); setDeleteTarget(profile) }}>
                                        <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" shapeRendering="crispEdges">
                                            <path d="M2 2h3v2h2v2h2V4h2V2h3v3h-2v2h-2v2h2v2h2v3h-3v-2H9v-2H7v2H5v2H2v-3h2V9h2V7H4V5H2Z" />
                                        </svg>
                                    </button>
                                    <div className="child-profile-heading">
                                        <ProfileAvatar code={profile.avatar} label={avatar?.name ?? 'Groda'} />
                                        <strong>{profile.nickname}</strong>
                                    </div>
                                    <div className="child-profile-actions child-profile-menu">
                                        <button type="button" className="exercise-button profile-train-button" disabled={busyWithProfile || loggingOut}
                                            aria-label={`Träna med ${profile.nickname}`}
                                            onClick={() => onSelectProfile({
                                                ...profile, avatarName: avatar?.name ?? 'Groda',
                                            })}>Träna</button>
                                        <button type="button" className="exercise-button profile-action-button" disabled={busyWithProfile || loggingOut}
                                            aria-label={`Ändra profil ${profile.nickname}`} onClick={() => {
                                                setEditing(profile.id)
                                                setNickname(profile.nickname)
                                                setAvatarCode(profile.avatar)
                                                setError('')
                                                setMessage('')
                                                setFormOpen(true)
                                            }}>Ändra</button>
                                        <button type="button" className="exercise-button profile-action-button" disabled={loggingOut || busyWithProfile}
                                            aria-label={`Visa framsteg för ${profile.nickname}`}
                                            aria-expanded={panel?.profileId === profile.id && panel.view === 'progress'}
                                            aria-controls={`child-progress-${profile.id}`}
                                            onClick={() => togglePanel(profile.id, 'progress')}>
                                            Visa framsteg
                                        </button>
                                        <button type="button" className="exercise-button profile-action-button" disabled={loggingOut || busyWithProfile}
                                            aria-label={`Välj träningsljud för ${profile.nickname}`}
                                            aria-expanded={panel?.profileId === profile.id && panel.view === 'training'}
                                            aria-controls={`child-training-${profile.id}`}
                                            onClick={() => togglePanel(profile.id, 'training')}>Välj träningsljud</button>
                                        <button type="button" className="exercise-button profile-action-button" disabled={loggingOut || busyWithProfile}
                                            aria-label={`Välj läsnivå för ${profile.nickname}`}
                                            aria-expanded={panel?.profileId === profile.id && panel.view === 'reading'} aria-controls={`reading-level-${profile.id}`}
                                            onClick={() => togglePanel(profile.id, 'reading')}>Välj läsnivå</button>
                                    </div>
                                    {panel?.profileId === profile.id && panel.view === 'progress' && (
                                        <ChildProgress childId={profile.id} nickname={profile.nickname}
                                            onSessionExpired={onSessionExpired} />
                                    )}
                                    {panel?.profileId === profile.id && panel.view === 'training' && (
                                        <ChildTrainingSettings childId={profile.id} nickname={profile.nickname}
                                            onSessionExpired={onSessionExpired} onSavingChange={setSavingTraining} />
                                    )}
                                    {panel?.profileId === profile.id && panel.view === 'reading' && (
                                        <ReadingLevelSettings childId={profile.id} nickname={profile.nickname}
                                            onSessionExpired={onSessionExpired} onSavingChange={setSavingReading} />
                                    )}
                                </li>
                            )
                        })}
                    </ul>
                </section>
            )}
            <dialog ref={deleteDialog} className="profile-delete-dialog"
                aria-labelledby="delete-profile-title" aria-describedby="delete-profile-description"
                onCancel={(event) => { if (deleting) event.preventDefault() }}
                onClose={() => {
                    if (!profiles.some((profile) => profile.id === deleteTarget?.id)) addProfileButton.current?.focus()
                    setDeleteTarget(null)
                    setDeleteError('')
                }}>
                <h2 id="delete-profile-title">Ta bort profilen {deleteTarget?.nickname}?</h2>
                <p id="delete-profile-description">Profilens framsteg och inställningar tas också bort. Detta går inte att ångra.</p>
                {deleteError && <p role="alert">{deleteError}</p>}
                <div className="child-profile-actions parent-account-actions">
                    <button type="button" className="exercise-button" disabled={deleting}
                        onClick={() => deleteDialog.current?.close()}>Avbryt</button>
                    <button type="button" className="exercise-button profile-delete-confirm" disabled={deleting}
                        onClick={() => void deleteProfile()}>{deleting ? 'Tar bort…' : 'Ta bort profilen'}</button>
                </div>
            </dialog>
        </>
    )
}

export default ChildProfiles
