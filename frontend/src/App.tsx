import { useCallback, useEffect, useState } from 'react'
import ExerciseCard from './components/ExerciseCard'
import PronunciationExercise from './components/PronunciationExercise'
import ReadingExercise from './components/ReadingExercise'
import WordGame from './components/WordGame'
import ParentAccount from './components/ParentAccount'
import ChildProfilePicker from './components/ChildProfilePicker'
import ParentSettingsButton from './components/ParentSettingsButton'
import ProfileAvatar from './components/ProfileAvatar'
import HomeReturnButton from './components/HomeReturnButton'
import ExerciseHeading from './components/ExerciseHeading'
import type { SelectedChild } from './components/ChildProfiles'
import './App.css'

function App() {
  const [selectedExercise, setSelectedExercise] = //setSelectedExercise uppdaterar valet och får react att uppdatera det som visas
    useState<string | null>(null) //Valet får vara text eller null.
  const [selectedChild, setSelectedChild] = useState<SelectedChild | null>(null)
  const [signedIn, setSignedIn] = useState(false)
  const clearSelectedChild = useCallback(() => setSelectedChild(null), [])
  const sessionEnded = useCallback(() => {
    setSignedIn(false)
    setSelectedChild(null)
  }, [])

  useEffect(() => {
    if (selectedExercise !== null) return
    const controller = new AbortController()
    async function checkSession() {
      try {
        const response = await fetch('/api/auth/me', { signal: controller.signal, cache: 'no-store' })
        if (!response.ok) return
        const data: { user: { id: number } | null } = await response.json()
        if (!controller.signal.aborted) {
          setSignedIn(data.user !== null)
          if (!data.user) setSelectedChild(null)
        }
      } catch {
        // Kontovyn hanterar anslutningsfel och ger möjlighet att försöka igen.
      }
    }
    void checkSession()
    return () => controller.abort()
  }, [selectedExercise])

  if (selectedExercise !== null) { //Kontrollerar om övning har valts.
    const isTraining = ['Uttalsträning', 'Lästräning', 'Ordspel'].includes(selectedExercise)
    const hasRetroHeading = isTraining || selectedExercise === 'Välj profil' || selectedExercise === 'Förälder'
    return ( //Om övning vald, returnera övningsvyn. Annars, fortsätt funktion till startsidan.
      <div className={`app-page${hasRetroHeading ? ' app-page-training' : ''}`}>
      <main className={`start-page${hasRetroHeading ? ' training-page' : ''}${selectedExercise === 'Lästräning' ? ' reading-page' : ''}${selectedExercise === 'Ordspel' ? ' wordgame-page' : ''}${selectedExercise === 'Välj profil' ? ' profile-picker-page' : ''}${selectedExercise === 'Förälder' ? ' parent-page' : ''}`}>
        {selectedExercise !== 'Uttalsträning' && selectedExercise !== 'Lästräning' && selectedExercise !== 'Ordspel' && selectedExercise !== 'Välj profil' && (
          <HomeReturnButton onClick={() => setSelectedExercise(null)} />
        )}

        {!hasRetroHeading && (
          <h1>{selectedExercise}</h1>
        )}
        {selectedExercise === 'Förälder' && <ExerciseHeading title="Inställningar" />}

        {selectedExercise === 'Välj profil' && (
          <ChildProfilePicker onReturnToStart={() => setSelectedExercise(null)}
            onParentPanel={() => setSelectedExercise('Förälder')} onSessionExpired={sessionEnded}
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
          <ParentAccount onSessionEnded={sessionEnded}
            onChooseProfile={() => setSelectedExercise('Välj profil')}
            onAuthenticated={() => { setSignedIn(true); setSelectedChild(null); setSelectedExercise('Välj profil') }}
            onSelectProfile={(profile) => {
            setSelectedChild(profile)
            setSelectedExercise(null)
          }} />
        )}
      </main>
      <div className="home-floor" aria-hidden="true" />
      </div>
    )
  }

  return (
    <main className="home-page">
      <div className={`home-shell${signedIn ? ' home-shell-signed-in' : ''}`}>
        <header className="home-header">
          <div className="start-page-actions">
            {signedIn && selectedChild && (
              <div className="active-child home-active-child">
                <p><ProfileAvatar code={selectedChild.avatar} label={selectedChild.avatarName} />{' '}
                  Tränar som <strong>{selectedChild.nickname}</strong></p>
                <button type="button" className="account-mode-button"
                  onClick={() => setSelectedExercise('Välj profil')}>Byt profil</button>
              </div>
            )}
            {signedIn && !selectedChild && (
              <button type="button" className="exercise-button profile-retro-button"
                onClick={() => setSelectedExercise('Välj profil')}>Välj profil</button>
            )}
            {signedIn ? (
              <ParentSettingsButton onClick={() => setSelectedExercise('Förälder')} />
            ) : (
              <button type="button" className="exercise-button parent-retro-button"
                onClick={() => setSelectedExercise('Förälder')}>Logga in</button>
            )}
          </div>
        </header>
        <h1 className="home-logo">
          <span className="visually-hidden">Språkpaddan</span>
          <svg viewBox="175 341 694 536" aria-hidden="true" focusable="false">
            <image href="/img/logotitel.png" width="1024" height="1024" />
          </svg>
        </h1>
        <nav className="home-activities" aria-label="Välj övning">
          <ExerciseCard title="Uttalsträning" image="/img/frogspeech1.png" imageViewBox="45 113 917 851"
            imageLabel="En padda som pratar" onSelect={() => setSelectedExercise('Uttalsträning')} />
          <ExerciseCard title="Lästräning" image="/img/morepastel2.png" imageViewBox="89 65 898 899"
            imageLabel="En groda som läser en bok" onSelect={() => setSelectedExercise('Lästräning')} />
          <ExerciseCard title="Ordspel" image="/img/pastelfrog3.png" imageViewBox="56 68 837 911"
            imageLabel="En groda som visar ett bildkort" onSelect={() => setSelectedExercise('Ordspel')} />
        </nav>
      </div>
      <div className="home-floor" aria-hidden="true" />
    </main>
  )
}

export default App
