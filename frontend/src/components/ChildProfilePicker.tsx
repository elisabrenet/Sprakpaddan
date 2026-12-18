import { useEffect, useState } from 'react'
import type { ChildProfile } from './profileTypes'
import ParentSettingsButton from './ParentSettingsButton'
import ProfileAvatar from './ProfileAvatar'
import HomeReturnButton from './HomeReturnButton'
import ExerciseHeading from './ExerciseHeading'
import { useTranslations, type FeedbackState } from '../i18n'

type Props = {
    onSelectProfile: (profile: ChildProfile) => void
    onParentPanel: () => void
    onReturnToStart: () => void
    onSessionExpired: () => void
}

function ChildProfilePicker({ onSelectProfile, onParentPanel, onReturnToStart, onSessionExpired }: Props) {
    const { buttons, feedback, profiles: ui } = useTranslations()
    const [profiles, setProfiles] = useState<ChildProfile[]>([])
    const [loading, setLoading] = useState(true)
    const [signedOut, setSignedOut] = useState(false)
    const [error, setError] = useState<FeedbackState>('')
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
                const data: { profiles: ChildProfile[] } = await response.json()
                if (!controller.signal.aborted) {
                    setProfiles(data.profiles)
                }
            } catch {
                if (!controller.signal.aborted) setError('pickerLoad')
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
            <ExerciseHeading title={ui.pick} />
            <div className="profile-picker-content">
                {loading ? <p role="status">{ui.pickerLoading}</p> : error ? (
                    <>
                        <p role="alert">{feedback[error]}</p>
                        <button type="button" className="exercise-button" onClick={() => {
                            setError(''); setLoading(true); setRetry((value) => value + 1)
                        }}>{buttons.retry}</button>
                    </>
                ) : signedOut ? (
                    <>
                        <p>{ui.askSignIn}</p>
                        <button type="button" className="exercise-button" onClick={onParentPanel}>{buttons.signIn}</button>
                    </>
                ) : profiles.length === 0 ? (
                    <>
                        <p>{ui.askAdd}</p>
                        <ParentSettingsButton onClick={onParentPanel} />
                    </>
                ) : (
                    <>
                        <ul className="profile-picker-list">
                            {profiles.map((profile) => (
                                <li key={profile.id}>
                                    <button type="button" className="profile-picker-button"
                                        aria-label={buttons.selectNamedProfile.replace('{name}', () => profile.nickname)}
                                        onClick={() => onSelectProfile(profile)}>
                                        <ProfileAvatar code={profile.avatar} className="profile-picker-avatar" />
                                        <span>{profile.nickname}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </div>
        </>
    )
}

export default ChildProfilePicker
