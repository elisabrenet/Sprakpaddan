import { useRef } from 'react'
import { publicAsset } from '../demo'
import { messages, type Language } from '../i18n'

const flags: Record<Language, string> = {
    sv: '/img/swe1.png',
    en: '/img/eng1.png',
}

type Props = {
    language: Language
    onChange: (language: Language) => void
}

export default function LanguagePicker({ language, onChange }: Props) {
    const details = useRef<HTMLDetailsElement>(null)
    const trigger = useRef<HTMLElement>(null)
    const otherLanguage = language === 'sv' ? 'en' : 'sv'
    const labels = messages[language].languagePicker
    const triggerLabel = labels.changeLanguage + ' (' + labels[language] + ')'

    function closePicker() {
        if (details.current) details.current.open = false
        trigger.current?.focus()
    }

    return (
        <details ref={details} className="language-picker" lang={language} onKeyDown={(event) => {
            if (event.key === 'Escape' && details.current?.open) {
                event.preventDefault()
                closePicker()
            }
        }}>
            <summary ref={trigger} className="language-picker-button"
                aria-label={triggerLabel} title={triggerLabel}>
                <img src={publicAsset(flags[language])} alt="" width={36} height={24} />
            </summary>
            <button type="button" className="language-picker-button language-picker-option"
                aria-label={labels[otherLanguage]} title={labels[otherLanguage]} onClick={() => {
                    onChange(otherLanguage)
                    closePicker()
                }}>
                <img src={publicAsset(flags[otherLanguage])} alt="" width={36} height={24} />
            </button>
        </details>
    )
}
