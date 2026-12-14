import { useCallback, useState } from 'react'
import ExerciseCard from './components/ExerciseCard'
import PronunciationExercise from './components/PronunciationExercise'
import ReadingExercise from './components/ReadingExercise'
import WordGame from './components/WordGame'
import ParentAccount from './components/ParentAccount'
import ChildProfilePicker from './components/ChildProfilePicker'
import type { SelectedChild } from './components/ChildProfiles'
import './App.css'

function App() {
  const [selectedExercise, setSelectedExercise] = //setSelectedExercise uppdaterar valet och får react att uppdatera det som visas
    useState<string | null>(null) //Valet får vara text eller null.
  const [selectedChild, setSelectedChild] = useState<SelectedChild | null>(null)
  const clearSelectedChild = useCallback(() => setSelectedChild(null), [])

  if (selectedExercise !== null) { //Kontrollerar om övning har valts.
    return ( //Om övning vald, returnera övningsvyn. Annars, fortsätt funktion till startsidan.
      <main className="start-page">
        {selectedExercise !== 'Uttalsträning' && selectedExercise !== 'Lästräning' && selectedExercise !== 'Ordspel' && selectedExercise !== 'Välj profil' && (
          <button //Tillbaka knappen sätter valet till null, för att visa startsidan.
            type="button"
            className="exercise-button"
            onClick={() => setSelectedExercise(null)}>Tillbaka till startsidan
          </button>
        )}

        <h1>{selectedExercise === 'Välj profil' ? 'Vem vill träna?' : selectedExercise}</h1>

        {selectedExercise === 'Välj profil' && (
          <ChildProfilePicker onReturnToStart={() => setSelectedExercise(null)}
            onParentPanel={() => setSelectedExercise('Förälder')} onSessionExpired={clearSelectedChild}
            onSelectProfile={(profile) => { setSelectedChild(profile); setSelectedExercise(null) }} />
        )}

        {selectedExercise === 'Uttalsträning' && (
          <PronunciationExercise key={selectedChild?.id ?? 'guest'} onReturnToStart={() => setSelectedExercise(null)}
            childId={selectedChild?.id ?? null} onProfileUnavailable={clearSelectedChild} />
        )}
        {selectedExercise === 'Lästräning' && (
          <ReadingExercise key={selectedChild?.id ?? 'guest'} childId={selectedChild?.id ?? null}
            onReturnToStart={() => setSelectedExercise(null)} onProfileUnavailable={clearSelectedChild} />
        )}
        {selectedExercise === 'Ordspel' && (
          <WordGame key={selectedChild?.id ?? 'guest'} childId={selectedChild?.id ?? null}
            onReturnToStart={() => setSelectedExercise(null)} onProfileUnavailable={clearSelectedChild} />
        )}
        {selectedExercise === 'Förälder' && (
          <ParentAccount onSessionEnded={clearSelectedChild}
            onChooseProfile={() => setSelectedExercise('Välj profil')}
            onAuthenticated={() => { setSelectedChild(null); setSelectedExercise('Välj profil') }}
            onSelectProfile={(profile) => {
            setSelectedChild(profile)
            setSelectedExercise(null)
          }} />
        )}
      </main>
    )
  }

  return (
    <main className="start-page">
      <header className="start-page-header">
        <h1>Språkpaddan</h1>
        <button type="button" className="exercise-button retro-button parent-retro-button"
          onClick={() => setSelectedExercise('Förälder')}>Förälder</button>
      </header>
      <p>Träna på ord och läsning i din egen takt.</p>
      {!selectedChild && (
        <button type="button" className="exercise-button" onClick={() => setSelectedExercise('Välj profil')}>Välj profil</button>
      )}
      {selectedChild && (
        <div className="active-child">
          <p><span role="img" aria-label={selectedChild.avatarName}>{selectedChild.emoji}</span>{' '}
            Tränar som <strong>{selectedChild.nickname}</strong></p>
          <button type="button" className="account-mode-button"
            onClick={() => setSelectedExercise('Välj profil')}>Byt profil</button>
        </div>
      )}

      <ExerciseCard
        title="Uttalsträning"
        buttonClassName="retro-button"
        description="Lyssna på ord och öva på att säga dem."
        onSelect={() => setSelectedExercise('Uttalsträning')} //Funktion som körs vid klick
      />

      <ExerciseCard
        title="Lästräning"
        buttonClassName="retro-button"
        description="Läs en mening och svara på en fråga."
        onSelect={() => setSelectedExercise('Lästräning')}
      />

      <ExerciseCard
        title="Ordspel"
        buttonClassName="retro-button"
        description="Öva på att koppla ord till bilder."
        onSelect={() => setSelectedExercise('Ordspel')}
      />
    </main>
  )
}

export default App
