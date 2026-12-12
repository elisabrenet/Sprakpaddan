import { useState } from 'react'
import ExerciseCard from './components/ExerciseCard'
import PronunciationExercise from './components/PronunciationExercise'
import './App.css'

function App() {
  const [selectedExercise, setSelectedExercise] = //setSelectedExercise uppdaterar valet och får react att uppdatera det som visas
    useState<string | null>(null) //Valet får vara text eller null.

  if (selectedExercise !== null) { //Kontrollerar om övning har valts.
    return ( //Om övning vald, returnera övningsvyn. Annars, fortsätt funktion till startsidan.
      <main className="start-page">
        <button //Tillbaka knappen sätter valet till null, för att visa startsidan.
          type="button"
          className="exercise-button"
          onClick={() => setSelectedExercise(null)}>Tillbaka till startsidan
        </button>

        <h1>{selectedExercise}</h1>

        {selectedExercise === 'Uttalsträning' && (
          <PronunciationExercise />
        )}
      </main>
    )
  }

  return (
    <main className="start-page">
      <h1>Språkpaddan</h1>
      <p>Träna på ord och läsning i din egen takt.</p>

      <ExerciseCard
        title="Uttalsträning"
        description="Lyssna på ord och öva på att säga dem."
        onSelect={() => setSelectedExercise('Uttalsträning')} //Funktion som körs vid klick
      />

      <ExerciseCard
        title="Lästräning"
        description="Utforska ord, språkljud och stavelser."
        onSelect={() => setSelectedExercise('Lästräning')}
      />

      <ExerciseCard
        title="Ordspel"
        description="Öva på att koppla ord till bilder."
        onSelect={() => setSelectedExercise('Ordspel')}
      />
    </main>
  )
}

export default App