import translations from './translations.json'

export type Language = keyof typeof translations
export const messages = translations
