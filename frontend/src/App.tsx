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
import LanguagePicker from './components/LanguagePicker'
import { messages, TranslationContext, type Language } from './i18n'
import type { ChildProfile } from './components/profileTypes'
import { isDemo, publicAsset } from './demo'
import './App.css'

const pageClasses = {
  Uttalsträning: '',
  Lästräning: 'reading-page',
  Ordspel: 'wordgame-page',
  'Välj profil': 'profile-picker-page',
  Förälder: 'parent-page',
}

function App() {
  const [language, setLanguage] = useState<Language>('sv')
  return (
    <TranslationContext.Provider value={messages[language]}>
      <AppContent language={language} setLanguage={setLanguage} />
    </TranslationContext.Provider>
  )
}

function AppContent({ language, setLanguage }: {
  language: Language
  setLanguage: (language: Language) => void
}) {
  const t = messages[language]
  const [selectedExercise, setSelectedExercise] = useState<keyof typeof pageClasses | null>(null)
  const [selectedChild, setSelectedChild] = useState<ChildProfile | null>(null)
  const [signedIn, setSignedIn] = useState(false)
  const clearSelectedChild = useCallback(() => setSelectedChild(null), [])
  const sessionEnded = useCallback(() => {
    setSignedIn(false)
    setSelectedChild(null)
  }, [])

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  useEffect(() => {
    if (isDemo || selectedExercise !== null) return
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

  if (selectedExercise !== null) {
    return (
      <div className="app-page app-page-training">
        <LanguagePicker language={language} onChange={setLanguage} />
        <main className={`start-page training-page ${pageClasses[selectedExercise]}`}>
          {selectedExercise === 'Förälder' && (
            <HomeReturnButton onClick={() => setSelectedExercise(null)} />
          )}

          {selectedExercise === 'Förälder' && <ExerciseHeading title={t.home.settings} />}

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
              onProfileDeleted={(id) => setSelectedChild((current) => current?.id === id ? null : current)}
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
      <div className="home-shell">
        <header className="home-header">
          <LanguagePicker language={language} onChange={setLanguage} />
          <div className="start-page-actions">
            {signedIn && selectedChild && (
              <div className="active-child home-active-child">
                <p><ProfileAvatar code={selectedChild.avatar} label={t.avatars[selectedChild.avatar as keyof typeof t.avatars] ?? t.avatars.frog} />{' '}
                  {t.home.trainingAs} <strong>{selectedChild.nickname}</strong></p>
                <button type="button" className="account-mode-button"
                  onClick={() => setSelectedExercise('Välj profil')}>{t.buttons.switchProfile}</button>
              </div>
            )}
            {signedIn && !selectedChild && (
              <button type="button" className="exercise-button profile-retro-button"
                onClick={() => setSelectedExercise('Välj profil')}>{t.buttons.chooseProfile}</button>
            )}
            {!isDemo && (signedIn ? (
              <ParentSettingsButton onClick={() => setSelectedExercise('Förälder')} />
            ) : (
              <button type="button" className="exercise-button parent-retro-button"
                onClick={() => setSelectedExercise('Förälder')}>{t.buttons.signIn}</button>
            ))}
          </div>
        </header>
        <h1 className="home-logo">
          <span className="visually-hidden">Språkpaddan</span>
          <svg viewBox="175 341 694 536" aria-hidden="true" focusable="false">
            <image href={publicAsset('/img/logotitel.png')} width="1024" height="1024" />
          </svg>
        </h1>
        <nav className="home-activities" aria-label={t.home.chooseExercise}>
          <ExerciseCard title={t.home.pronunciation} image={publicAsset('/img/frogspeech1.png')} imageViewBox="45 113 917 851"
            imageLabel={t.home.speakingFrog} onSelect={() => setSelectedExercise('Uttalsträning')} />
          <ExerciseCard title={t.home.reading} image={publicAsset('/img/morepastel2.png')} imageViewBox="89 65 898 899"
            imageLabel={t.home.readingFrog} onSelect={() => setSelectedExercise('Lästräning')} />
          <ExerciseCard title={t.home.wordGame} image={publicAsset('/img/pastelfrog3.png')} imageViewBox="56 68 837 911"
            imageLabel={t.home.cardFrog} onSelect={() => setSelectedExercise('Ordspel')} />
        </nav>
      </div>
      <div className="home-floor" aria-hidden="true" />
    </main>
  )
}

export default App
