type Props = { onClick: () => void }

function ParentSettingsButton({ onClick }: Props) {
  return (
    <button type="button" className="exercise-button parent-settings-button"
      aria-label="Förälderinställningar" title="Förälderinställningar" onClick={onClick}>
      <span className="settings-icon" aria-hidden="true" />
    </button>
  )
}

export default ParentSettingsButton
