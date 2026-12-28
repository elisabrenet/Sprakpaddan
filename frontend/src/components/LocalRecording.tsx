import { useEffect, useRef, useState, type RefObject } from 'react'
import { useTranslations, type FeedbackState } from '../i18n'

type Props = {
    audioRef: RefObject<HTMLAudioElement | null>
    onStopExample: () => void
    onRecordingChange: (active: boolean) => void
    onClipChange: (available: boolean) => void
}

type Capture = {
    stream?: MediaStream
    recorder?: MediaRecorder
    timeout?: number
    restoreAudioSession?: () => void
}

const recordingLimitMs = 20_000

function prepareRecordingAudioSession() {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
    if (!session) return
    const previousType = session.type
    try {
        session.type = 'play-and-record'
    } catch {
        return
    }
    return () => {
        try { session.type = previousType } catch { /* Safari kan neka ett byte av ljudläge. */ }
    }
}

function releaseCapture(capture: Capture) {
    window.clearTimeout(capture.timeout)
    capture.stream?.getTracks().forEach((track) => track.stop())
    capture.restoreAudioSession?.()
    capture.restoreAudioSession = undefined
}

function LocalRecording({ audioRef, onStopExample, onRecordingChange, onClipChange }: Props) {
    const { buttons, feedback, recording: status } = useTranslations()
    const captureRef = useRef<Capture | null>(null)
    const clipRef = useRef('')
    const [phase, setPhase] = useState<'idle' | 'requesting' | 'recording' | 'finishing'>('idle')
    const [clipUrl, setClipUrl] = useState('')
    const [playing, setPlaying] = useState(false)
    const [error, setError] = useState<FeedbackState>('')

    useEffect(() => {
        const audio = audioRef.current
        return () => {
            audio?.pause()
            const capture = captureRef.current
            if (capture) {
                captureRef.current = null
                releaseCapture(capture)
                onRecordingChange(false)
            }
            if (clipRef.current) URL.revokeObjectURL(clipRef.current)
        }
    }, [audioRef, onRecordingChange])

    function finishCapture(capture: Capture) {
        releaseCapture(capture)
        if (captureRef.current !== capture) return false
        captureRef.current = null
        onRecordingChange(false)
        setPhase('idle')
        return true
    }

    function stopRecording() {
        const recorder = captureRef.current?.recorder
        if (!recorder || recorder.state !== 'recording') return
        setPhase('finishing')
        recorder.stop()
    }

    async function startRecording() {
        if (captureRef.current) return
        setError('')
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
            setError('recordingUnsupported')
            return
        }

        const capture: Capture = {}
        captureRef.current = capture
        setPhase('requesting')
        onRecordingChange(true)
        onStopExample()
        audioRef.current?.pause()

        try {
            capture.restoreAudioSession = prepareRecordingAudioSession()
            capture.stream = await navigator.mediaDevices.getUserMedia({ audio: true })
            if (captureRef.current !== capture) {
                releaseCapture(capture)
                return
            }

            const recorder = new MediaRecorder(capture.stream)
            capture.recorder = recorder
            const chunks: Blob[] = []
            recorder.ondataavailable = ({ data }) => {
                if (data.size > 0) chunks.push(data)
            }
            recorder.onerror = () => {
                if (finishCapture(capture)) setError('recordingInterrupted')
            }
            recorder.onstop = () => {
                if (!finishCapture(capture)) return
                if (chunks.length === 0) {
                    setError('recordingEmpty')
                    return
                }
                const url = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType || chunks[0].type }))
                clipRef.current = url
                setClipUrl(url)
                onClipChange(true)
            }

            recorder.start()
            if (clipRef.current) URL.revokeObjectURL(clipRef.current)
            clipRef.current = ''
            setClipUrl('')
            onClipChange(false)
            setPhase('recording')
            capture.timeout = window.setTimeout(stopRecording, recordingLimitMs)
        } catch (reason) {
            if (!finishCapture(capture)) return
            setError(reason instanceof DOMException && reason.name === 'NotAllowedError'
                ? 'microphonePermission'
                : 'microphoneUnavailable')
        }
    }

    async function playRecording() {
        const audio = audioRef.current
        if (!audio || !clipUrl || captureRef.current) return
        if (!audio.paused) {
            audio.pause()
            return
        }
        onStopExample()
        setError('')
        audio.currentTime = 0
        try {
            await audio.play()
        } catch (reason) {
            if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
                setError('recordingPlayback')
            }
        }
    }

    const recording = phase === 'recording'
    const recordLabel = recording ? buttons.stopRecording : clipUrl ? buttons.recordAgain : buttons.recordAttempt
    const playLabel = playing ? buttons.stopMyRecording : buttons.playMyRecording

    return (
        <div>
            <div className="sentence-audio-controls">
                <button type="button" className="listen-icon-button recording-button" aria-label={recordLabel} title={recordLabel}
                    disabled={phase === 'requesting' || phase === 'finishing'}
                    onClick={() => recording ? stopRecording() : void startRecording()}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        {recording ? (
                            <rect className="recording-indicator" x="6" y="6" width="12" height="12" rx="2"
                                fill="currentColor" stroke="none" />
                        ) : (
                            <>
                                <rect x="9" y="3" width="6" height="12" rx="3" />
                                <path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-3 0h6" />
                            </>
                        )}
                    </svg>
                </button>
                {clipUrl && (
                    <button type="button" className="listen-icon-button recording-playback-button" aria-label={playLabel} title={playLabel}
                        disabled={phase !== 'idle'} onClick={() => void playRecording()}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            {playing ? <rect x="6" y="6" width="12" height="12" rx="2" /> : (
                                <>
                                    <path d="m11 5-6 4H2v6h3l6 4V5Z" />
                                    <path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
                                </>
                            )}
                        </svg>
                    </button>
                )}
            </div>
            <p role="status" className={phase === 'idle' ? 'visually-hidden' : 'recording-status'}>{phase === 'requesting' ? status.requesting
                : phase === 'recording' ? status.recording : phase === 'finishing' ? status.finishing : ''}</p>
            {error && <p role="alert">{feedback[error]}</p>}
            <audio ref={audioRef} src={clipUrl || undefined} preload="none"
                onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
        </div>
    )
}

export default LocalRecording
