import { useEffect, useState } from 'react'
import HomeReturnButton from './HomeReturnButton'
import ExerciseHeading from './ExerciseHeading'
import { WordGameMascot } from './WordGameControls'
import { useTranslations } from '../i18n'
import {
    loadPond, earnPondReward, savePondLayout, countAvailableItems, getCollectedKinds,
    pondKinds, pondCenter, pondSlotCount, type PondKind, type PondState,
} from '../data/pond'

const decorations = {
    lily: <>
        <path d="M8 24 20 12h24l12 12v20L44 54H20L8 44Z" fill="#6ba66a" stroke="#123f39" strokeWidth="3" />
        <path d="m32 32 22-10-10 18Z" fill="#b6dfcb" />
        <path d="m18 39 14-7-7-13m7 13 10 13" fill="none" stroke="#39794e" strokeWidth="2" />
    </>,
    flower: <>
        <path d="M32 54V28m0 16L18 36m14 14 14-10" fill="none" stroke="#39794e" strokeWidth="5" />
        <path d="M24 10h16v10h10v16H40v10H24V36H14V20h10Z" fill="#eabdc5" stroke="#123f39" strokeWidth="3" />
        <path d="M25 21h14v14H25Z" fill="#eddc91" stroke="#123f39" strokeWidth="2" />
    </>,
    stone: <>
        <path d="m8 42 8-20 18-8 16 10 8 20-10 8H18Z" fill="#a5bdb4" stroke="#123f39" strokeWidth="3" />
        <path d="m17 26 17-6 10 9H21Z" fill="#d9e7df" />
        <path d="m15 43 31-4 5 7H20Z" fill="#789b8d" />
    </>,
    reeds: <>
        <path d="M22 56V15m20 41V9M31 56V26" stroke="#39794e" strokeWidth="5" />
        <path d="M17 8h10v20H17Zm20-5h10v20H37Z" fill="#997c57" stroke="#123f39" strokeWidth="2" />
        <path d="M23 45 9 32m32 9 14-13" stroke="#6ba66a" strokeWidth="5" />
    </>,
    mushroom: <>
        <path d="M25 29h14v26H25Z" fill="#eadfc7" stroke="#123f39" strokeWidth="3" />
        <path d="m8 31 5-14L25 8h14l12 9 5 14Z" fill="#ce8893" stroke="#123f39" strokeWidth="3" />
        <path d="M19 18h7v7h-7Zm19-2h7v7h-7ZM29 9h6v6h-6Z" fill="#f9fdfb" />
    </>,
    butterfly: <>
        <path d="m29 29-8-17H9L5 27l15 7-11 5v13h14l8-14m4-9 8-17h12l4 15-15 7 11 5v13H41l-8-14" fill="#d0b6d5" stroke="#123f39" strokeWidth="3" />
        <path d="M29 22h6v23h-6Zm1-3-7-8m11 8 7-8" fill="#39794e" stroke="#123f39" strokeWidth="2" />
    </>,
}

function Decoration({ kind }: { kind: PondKind }) {
    return <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">{decorations[kind]}</svg>
}

function isProfileError(error: unknown) {
    return error instanceof Error && error.message === 'profile'
}

export function PondReward({ childId, runId, onOpenPond, onProfileUnavailable }: {
    childId: number | null
    runId: string
    onProfileUnavailable: () => void
    onOpenPond: () => void
}) {
    const { pond: text, buttons } = useTranslations()
    const [reward, setReward] = useState<PondKind | null>(null)
    const [failed, setFailed] = useState(false)
    const [retry, setRetry] = useState(0)

    useEffect(() => {
        let active = true
        void earnPondReward(childId, runId).then((result) => {
            if (active) setReward(result)
        }).catch((error: unknown) => {
            if (!active) return
            if (isProfileError(error)) onProfileUnavailable()
            else setFailed(true)
        })
        return () => { active = false }
    }, [childId, runId, onProfileUnavailable, retry])

    return <div className="pond-reward">
        {reward ? <>
            <span className="pond-decoration"><Decoration kind={reward} /></span>
            <p role="status">{text.earned.replace('{item}', text.items[reward])}</p>
            <button type="button" className="exercise-button" onClick={onOpenPond}>{text.open}</button>
        </> : failed ? <>
            <p role="alert">{text.rewardError}</p>
            <button type="button" className="exercise-button" onClick={() => {
                setFailed(false)
                setRetry((current) => current + 1)
            }}>{buttons.retry}</button>
        </> : <p role="status">{text.savingReward}</p>}
    </div>
}

function PondGoals({ pond }: { pond: PondState }) {
    const { pond: text } = useTranslations()
    const goals = [
        { key: 'collect', value: getCollectedKinds(pond).size, target: pondKinds.length },
        { key: 'practice', value: pond.rewards.length, target: 10 },
    ] as const

    return <section className="pond-goals" aria-labelledby="pond-goals-title">
        <h2 id="pond-goals-title">{text.goalsTitle}</h2>
        <ul>
            {goals.map(({ key, value, target }) => {
                const label = text.goals[key].replace('{count}', String(target))
                const complete = value >= target
                return <li key={key} data-complete={complete}>
                    <span>{label}</span>
                    <strong>{complete ? text.goalDone : `${value} / ${target}`}</strong>
                    <progress value={Math.min(value, target)} max={target} aria-label={label} />
                </li>
            })}
        </ul>
    </section>
}

export default function Pond({ childId, onReturnToStart, onProfileUnavailable }: {
    childId: number | null
    onReturnToStart: () => void
    onProfileUnavailable: () => void
}) {
    const { pond: text, buttons } = useTranslations()
    const [pond, setPond] = useState<PondState | null>(null)
    const [selected, setSelected] = useState<{ kind: PondKind; from?: number } | null>(null)
    const [loadingError, setLoadingError] = useState(false)
    const [saveError, setSaveError] = useState(false)
    const [saving, setSaving] = useState(false)
    const [retry, setRetry] = useState(0)

    useEffect(() => {
        const controller = new AbortController()
        void loadPond(childId, controller.signal).then((data) => {
            if (!controller.signal.aborted) setPond(data)
        }).catch((error: unknown) => {
            if (controller.signal.aborted) return
            if (isProfileError(error)) onProfileUnavailable()
            else setLoadingError(true)
        })
        return () => controller.abort()
    }, [childId, onProfileUnavailable, retry])

    async function saveLayout(layout: PondState['layout']) {
        if (!pond || saving) return
        setSaving(true)
        setSaveError(false)
        try {
            setPond(await savePondLayout(childId, layout))
            setSelected(null)
        } catch (error) {
            if (isProfileError(error)) onProfileUnavailable()
            else setSaveError(true)
        } finally {
            setSaving(false)
        }
    }

    function placeItem(slot: number) {
        if (!pond || saving) return
        if (!selected) {
            const kind = pond.layout[slot]
            if (kind) setSelected({ kind, from: slot })
            return
        }
        if (selected.from === slot) {
            setSelected(null)
            return
        }
        const layout = [...pond.layout]
        if (selected.from !== undefined) layout[selected.from] = layout[slot]
        layout[slot] = selected.kind
        void saveLayout(layout)
    }

    function returnItem() {
        if (!pond || selected?.from === undefined || saving) return
        const layout = [...pond.layout]
        layout[selected.from] = null
        void saveLayout(layout)
    }

    return <>
        <HomeReturnButton onClick={onReturnToStart} disabled={saving} />
        <ExerciseHeading title={text.title} />
        <section className="pronunciation-card exercise-status-card pond-card">
            {loadingError ? <>
                <p role="alert">{text.loadError}</p>
                <button type="button" className="exercise-button" onClick={() => {
                    setLoadingError(false)
                    setRetry((current) => current + 1)
                }}>{buttons.retry}</button>
            </> : !pond ? <p role="status">{text.loading}</p> : <>
                <div className="pond-layout">
                    <section className="pond-workspace" aria-label={text.title}>
                        <header className="pond-intro">
                            <p><strong>{text.instructions}</strong></p>
                        </header>
                        <div className="pond-scene">
                            <div className="pond-water" aria-hidden="true" />
                            <div className="pond-slots" role="group" aria-label={text.places}>
                                {pond.layout.map((kind, index) => index === pondCenter
                                    ? <div key={index} className="pond-resident"><WordGameMascot variant="speech" /></div>
                                    : <button key={index} type="button" className="pond-slot"
                                        disabled={saving || (!selected && !kind)}
                                        aria-pressed={selected?.from === index}
                                        aria-label={(kind ? text.occupiedPlace : text.emptyPlace)
                                            .replace('{number}', String(index + 1)).replace('{item}', kind ? text.items[kind] : '')}
                                        onClick={() => placeItem(index)}>
                                        {kind ? <Decoration kind={kind} /> : <span aria-hidden="true">{selected ? '+' : '·'}</span>}
                                    </button>)}
                            </div>
                        </div>
                        {selected && <div className="reading-finish-actions">
                            {selected.from !== undefined && <button type="button" className="exercise-button"
                                disabled={saving} onClick={returnItem}>{text.returnItem}</button>}
                            <button type="button" className="account-mode-button" disabled={saving}
                                onClick={() => setSelected(null)}>{buttons.cancel}</button>
                        </div>}
                        <p className="pond-help" role="status">{saving ? text.saving : selected
                            ? text.placeSelected.replace('{item}', text.items[selected.kind])
                            : pond.rewards.length === 0 ? text.empty : text.takeBack}</p>
                        {saveError && <p role="alert">{text.saveError}</p>}
                        <p className="pond-save-note">{childId === null ? text.guestSave : text.profileSave}</p>
                    </section>
                    <div className="pond-tools">
                        <section className="pond-collection" aria-labelledby="pond-collection-title">
                            <h2 id="pond-collection-title">{text.collection}</h2>
                            <p className="pond-summary">{text.summary.replace('{collected}', String(pond.rewards.length))
                                .replace('{placed}', String(pond.layout.filter(Boolean).length))
                                .replace('{places}', String(pondSlotCount - 1))}</p>
                            <div className="pond-inventory" role="group" aria-label={text.collection}>
                                {pondKinds.map((kind) => {
                                    const available = countAvailableItems(pond, kind)
                                    const active = selected?.from === undefined && selected?.kind === kind
                                    return <button key={kind} type="button"
                                        className={`reading-choice${active ? ' reading-choice-selected' : ''}`}
                                        aria-pressed={active} disabled={saving || available <= 0}
                                        onClick={() => setSelected(active ? null : { kind })}>
                                        <span className="pond-decoration"><Decoration kind={kind} /></span>
                                        <span>{text.items[kind]} <strong>× {available}</strong></span>
                                    </button>
                                })}
                            </div>
                        </section>
                        <PondGoals pond={pond} />
                    </div>
                </div>
            </>}
        </section>
    </>
}
