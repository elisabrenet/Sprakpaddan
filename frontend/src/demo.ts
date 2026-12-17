export const isDemo = import.meta.env.MODE === 'demo' || import.meta.env.VITE_DEMO === 'true'

export function publicAsset(path: string) {
    return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`
}

type DemoData = {
    routes: Record<string, unknown>
    answers: Record<string, number>
}

let demoData: Promise<DemoData> | undefined

export async function fetchExercise(path: string, init?: RequestInit) {
    if (!isDemo) return fetch(path, init)

    demoData ??= fetch(publicAsset('demo.json')).then(response => {
        if (!response.ok) throw new Error('Demoövningarna kunde inte laddas.')
        return response.json()
    })

    const { routes, answers } = await demoData
    const answerRoute = path.match(/^\/api\/(?:reading|wordgame)-exercises\/(\d+)\/answers$/)

    if (init?.method === 'POST' && answerRoute) {
        const { choiceId } = JSON.parse(String(init.body))
        return Response.json({
            correct: answers[answerRoute[1]] === choiceId,
            saved: false,
            choiceId,
        })
    }

    if (Object.hasOwn(routes, path)) return Response.json(routes[path])
    return Response.json({ error: 'Övningen hittades inte.' }, { status: 404 })
}