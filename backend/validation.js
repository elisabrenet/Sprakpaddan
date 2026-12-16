export const validId = (value) => Number.isInteger(value) && value > 0 && value <= 2147483647
export const validUuid = (value) => typeof value === 'string'
    && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value)

export function parseId(value) {
    return /^[1-9]\d*$/.test(value) ? Number(value) : NaN
}
