import { useEffect, useState } from 'react'
import type { SelectedChild } from './ChildProfiles'
import ParentSettingsButton from './ParentSettingsButton'
import ProfileAvatar from './ProfileAvatar'
import HomeReturnButton from './HomeReturnButton'
import ExerciseHeading from './ExerciseHeading'

type Profile = { id: number; nickname: string; avatar: string }
type Avatar = { code: string; name: string }
type Props = {
    onSelectProfile: (profile: SelectedChild) => void
    onParentPanel: () => void
    onReturnToStart: () => void
    onSessionExpired: () => void
}

function ChildProfilePicker({ onSelectProfile, onParentPanel, onReturnToStart, onSessionExpired }: Props) {
    const [profiles, setProfiles] = useState<Profile[]>([])
    const [avatars, setAvatars] = useState<Avatar[]>([])
    const [loading, setLoading] = useState(true)
    const [signedOut, setSignedOut] = useState(false)
    const [error, setError] = useState('')
    const [retry, setRetry] = useState(0)

    useEffect(() => {
        const controller = new AbortController()
        async function load() {
            try {
                const response = await fetch('/api/children', { signal: controller.signal, cache: 'no-store' })
                if (response.status === 401) {
                    if (!controller.signal.aborted) { setSignedOut(true); onSessionExpired() }
                    return
                }
                if (!response.ok) throw new Error()
                const data: { profiles: Profile[]; avatars: Avatar[] } = await response.json()
                if (!controller.signal.aborted) {
                    setProfiles(data.profiles)
                    setAvatars(data.avatars)
                }
            } catch {
                if (!controller.signal.aborted) setError('Profilerna kunde inte hämtas. Försök igen.')
            } finally {
                if (!controller.signal.aborted) setLoading(false)
            }
        }
        load()
        return () => controller.abort()
    }, [onSessionExpired, retry])

    return (
        <>
            <HomeReturnButton onClick={onReturnToStart} />
            <ExerciseHeading title="Vem vill träna?" />
            <div className="profile-picker-content">
                {loading ? <p role="status">Hämtar profiler…</p> : error ? (
                    <>
                        <p role="alert">{error}</p>
                        <button type="button" className="exercise-button" onClick={() => {
                            setError(''); setLoading(true); setRetry((value) => value + 1)
                        }}>Försök igen</button>
                    </>
                ) : signedOut ? (
                    <>
                        <p>Be en vuxen att logga in så kan du välja din profil.</p>
                        <button type="button" className="exercise-button" onClick={onParentPanel}>Logga in</button>
                    </>
                ) : profiles.length === 0 ? (
                    <>
                        <p>Det finns inga barnprofiler ännu. Be en vuxen att lägga till en profil.</p>
                        <ParentSettingsButton onClick={onParentPanel} />
                    </>
                ) : (
                    <>
                        <ul className="profile-picker-list">
                            {profiles.map((profile) => {
                                const avatar = avatars.find((item) => item.code === profile.avatar)
                                return (
                                    <li key={profile.id}>
                                        <button type="button" className="profile-picker-button"
                                            aria-label={`Välj profil ${profile.nickname}`}
                                            onClick={() => onSelectProfile({ ...profile,
                                                avatarName: avatar?.name ?? 'Groda' })}>
                                            <ProfileAvatar code={profile.avatar} className="profile-picker-avatar" />
                                            <span>{profile.nickname}</span>
                                        </button>
                                    </li>
                                )
                            })}
                        </ul>
                    </>
                )}
            </div>
        </>
    )
}

export default ChildProfilePicker
