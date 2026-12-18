import { useTranslations } from '../i18n'
type Props = { onClick: () => void; disabled?: boolean }

function HomeReturnButton({ onClick, disabled = false }: Props) {
  const { buttons } = useTranslations()
  return (
    <button type="button" className="exercise-button home-return-button" onClick={onClick}
      disabled={disabled} aria-label={buttons.backToHome} title={buttons.backToHome}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path fill="currentColor"
          d="M10 2h4v2h2v2h2v2h2v2h2v3h-4v9h-5v-7h-2v7H6v-9H2v-3h2V8h2V6h2V4h2V2Z" />
      </svg>
    </button>
  )
}

export default HomeReturnButton
