import { rateLimit } from 'express-rate-limit'

const minute = 60 * 1000

function createLimit(limit, windowMs, skip = () => false) {
    return rateLimit({
        limit,
        windowMs,
        skip,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (req, res) => {
            res.set('Cache-Control', 'no-store')
            res.status(429).json({ error: 'För många försök. Försök igen senare.' })
        },
    })
}

export function attemptLimit(limit) {
    return createLimit(limit, 15 * minute)
}

export function createApiLimits({ requests = 300, writes = 60, windowMs = minute } = {}) {
    return [
        createLimit(requests, windowMs),
        createLimit(writes, windowMs, (req) => ['GET', 'HEAD', 'OPTIONS'].includes(req.method)),
    ]
}
