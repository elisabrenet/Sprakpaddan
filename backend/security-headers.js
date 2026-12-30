import helmet from 'helmet'

export function createSecurityHeaders(production = process.env.NODE_ENV === 'production') {
    const headers = helmet({
        contentSecurityPolicy: {
            directives: {
                frameAncestors: ["'none'"],
                mediaSrc: ["'self'", 'blob:'],
                upgradeInsecureRequests: production ? [] : null,
            },
        },
        strictTransportSecurity: production ? { includeSubDomains: false } : false,
        xFrameOptions: { action: 'deny' },
    })

    return (req, res, next) => {
        res.set('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)')
        headers(req, res, next)
    }
}
