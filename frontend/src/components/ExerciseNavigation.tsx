import HomeReturnButton from './HomeReturnButton'
import { useTranslations } from '../i18n'

type Props = {
    onBack: () => void
    backLabel: string
    onReturnHome: () => void
    disabled?: boolean
}

export default function ExerciseNavigation({ onBack, backLabel, onReturnHome, disabled = false }: Props) {
    const { pronunciation } = useTranslations()
    return <nav className="pronunciation-navigation" aria-label={pronunciation.navigation}>
        <button type="button" className="exercise-button home-return-button"
            aria-label={backLabel} title={backLabel} onClick={onBack} disabled={disabled}>
            <span className="sound-return-icon" aria-hidden="true" />
        </button>
        <HomeReturnButton onClick={onReturnHome} disabled={disabled} />
    </nav>
}
