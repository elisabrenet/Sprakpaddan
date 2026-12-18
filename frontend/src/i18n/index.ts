import { createContext, useContext } from 'react'
import translations from './translations.json'

export type Language = keyof typeof translations
export const messages = translations

export type FeedbackKey = keyof typeof messages.sv.feedback
export type FeedbackState = FeedbackKey | ''

// The existing API returns Swedish messages. Keep their meaning without displaying raw server text.
const apiFeedbackKeys = new Map(
    (Object.keys(messages.sv.feedback) as FeedbackKey[]).map((key) => [messages.sv.feedback[key], key]),
)

export function apiFeedback(error: unknown, fallback: FeedbackKey): FeedbackKey {
    return typeof error === 'string' ? apiFeedbackKeys.get(error) ?? fallback : fallback
}

export function soundSymbol(name: string) {
    return name.replace(/-ljud$/i, '')
}

export const TranslationContext = createContext(messages.sv)

export function useTranslations() {
    return useContext(TranslationContext)
}
