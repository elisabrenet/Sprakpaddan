type ExerciseCardProps = {
  title: string
  description: string
  buttonClassName?: string
  onSelect: () => void //onSelect: prop och funktion: har typen void, funktionen tar inte emot några argument och lämnar inte tillbaka värden.
}

function ExerciseCard({
  title, description, onSelect, buttonClassName = '', }:
  ExerciseCardProps) {
  return (
    <section>
      <h2>{title}</h2>
      <p>{description}</p>

      <button type="button" className={`exercise-button ${buttonClassName}`} onClick={onSelect}> {/*Vid knappklick: React kör funktionen genom onClick=onSelect.*/}
        Välj {title.toLowerCase()} {/*Ändrar knapptexten till rätt text-titel.*/}
      </button>
    </section>
  )
}

export default ExerciseCard
