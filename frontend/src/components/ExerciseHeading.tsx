type Props = { title: string }

function ExerciseHeading({ title }: Props) {
  return (
    <header className="pronunciation-heading">
      <h1 className="pronunciation-title">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path fill="currentColor" fillRule="evenodd"
            d="M4 3h16v2h2v12h-2v2h-8v2H8v2H6v-4H4v-2H2V5h2V3Zm2 4v8h12V7H6Zm2 3h2v2H8v-2Zm6 0h2v2h-2v-2Z" />
        </svg>
        <span>{title}</span>
      </h1>
    </header>
  )
}

export default ExerciseHeading
