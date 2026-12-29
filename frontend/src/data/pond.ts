import { isDemo } from '../demo'

export const pondKinds = ['lily', 'flower', 'stone', 'reeds', 'mushroom', 'butterfly'] as const
export const pondSlotCount = 15
export const pondCenter = 7
export type PondKind = typeof pondKinds[number]
export type PondState = {
    rewards: { id: string; kind: PondKind }[]
    layout: (PondKind | null)[]
}

const storageKey = 'sprakpaddan-pond-demo-v1'

function isPondLayout(layout: unknown): layout is PondState['layout'] {
    return Array.isArray(layout) && layout.length === pondSlotCount && layout[pondCenter] === null
        && layout.every((kind) => kind === null || pondKinds.includes(kind))
}

export function countAvailableItems(pond: PondState, kind: PondKind): number {
    return pond.rewards.filter((reward) => reward.kind === kind).length
        - pond.layout.filter((item) => item === kind).length
}

export function getCollectedKinds(pond: PondState): Set<PondKind> {
    return new Set(pond.rewards.map((reward) => reward.kind))
}

function readLocalPond(): PondState {
    if (!isDemo) throw new Error('profile')
    const saved = localStorage.getItem(storageKey)
    if (!saved) return { rewards: [], layout: Array(pondSlotCount).fill(null) }
    const data: PondState = JSON.parse(saved)
    // Den gamla dammen behåller sina tre rader runt grodan.
    if (Array.isArray(data.layout) && data.layout.length === 9) {
        data.layout = [null, null, null, ...data.layout, null, null, null]
    }
    if (!Array.isArray(data.rewards) || !isPondLayout(data.layout)
        || !data.rewards.every((reward) => typeof reward.id === 'string' && pondKinds.includes(reward.kind))) {
        throw new Error('storage')
    }
    return data
}

async function requestPond(childId: number, path = '', body?: object, signal?: AbortSignal) {
    const response = await fetch(`/api/children/${childId}/pond${path}`, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store', signal,
    })
    if (response.status === 401 || response.status === 404) throw new Error('profile')
    if (!response.ok) throw new Error('pond')
    return response.json()
}

export async function loadPond(childId: number | null, signal?: AbortSignal): Promise<PondState> {
    return childId === null ? readLocalPond() : requestPond(childId, '', undefined, signal)
}

export async function earnPondReward(childId: number | null, runId: string): Promise<PondKind> {
    if (childId !== null) return (await requestPond(childId, '/rewards', { runId })).kind
    const pond = readLocalPond()
    const previous = pond.rewards.find((reward) => reward.id === runId)
    if (previous) return previous.kind
    const collected = getCollectedKinds(pond)
    const kind = pondKinds.find((kind) => !collected.has(kind))
        ?? pondKinds[pond.rewards.length % pondKinds.length]
    pond.rewards.push({ id: runId, kind })
    localStorage.setItem(storageKey, JSON.stringify(pond))
    return kind
}

export async function savePondLayout(childId: number | null, layout: PondState['layout']): Promise<PondState> {
    if (childId !== null) return requestPond(childId, '/layout', { layout })
    const updated = { ...readLocalPond(), layout }
    if (!isPondLayout(layout) || pondKinds.some((kind) => countAvailableItems(updated, kind) < 0)) {
        throw new Error('layout')
    }
    localStorage.setItem(storageKey, JSON.stringify(updated))
    return updated
}
