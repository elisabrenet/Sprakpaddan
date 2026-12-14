type ExerciseCardProps = {
  title: string
  image: string
  imageViewBox: string
  imageLabel: string
  onSelect: () => void
}

function ExerciseCard({ title, image, imageViewBox, imageLabel, onSelect }: ExerciseCardProps) {
  return (
    <div className="home-activity">
      <button type="button" className="exercise-button home-exercise-button"
        aria-label={`Välj ${title.toLowerCase()}`} onClick={onSelect}>
        {title}
      </button>
      <svg className="home-mascot" viewBox={imageViewBox} role="img" aria-label={imageLabel} focusable="false">
        <image href={image} width="1024" height="1024" />
      </svg>
    </div>
  )
}

export default ExerciseCard
