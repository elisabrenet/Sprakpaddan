import { once } from 'node:events'

export async function startServer(t, app) {
    const server = app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => new Promise((resolve) => server.close(resolve)))
    const origin = 'http://127.0.0.1:' + server.address().port
    return (path, options) => fetch(origin + path, options)
}
