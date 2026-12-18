import { useTranslations } from '../i18n'
type Props = { onClick: () => void }

function ParentSettingsButton({ onClick }: Props) {
  const { buttons } = useTranslations()
  return (
    <button type="button" className="exercise-button parent-settings-button"
      aria-label={buttons.parentSettings} title={buttons.parentSettings} onClick={onClick}>
      <span className="settings-icon" aria-hidden="true" />
    </button>
  )
}

export default ParentSettingsButton
