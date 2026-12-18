import { useCallback, useEffect, useState } from 'react'
import ExerciseCard from './components/ExerciseCard'
import PronunciationExercise from './components/PronunciationExercise'
import ChoiceExercise from './components/ChoiceExercise'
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

type Page = 'pronunciation' | 'reading' | 'wordgame' | 'profiles' | 'parent'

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
  const [page, setPage] = useState<Page | null>(null)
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
    if (isDemo || page !== null) return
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
  }, [page])

  function returnHome() {
    setPage(null)
  }

  function selectProfile(profile: ChildProfile) {
    setSelectedChild(profile)
    returnHome()
  }

  if (page !== null) {
    return (
      <div className="app-page app-page-training">
        <LanguagePicker language={language} onChange={setLanguage} />
        <main className={`start-page training-page${page === 'parent' ? ' parent-page' : ''}`}>
          {page === 'profiles' && (
            <ChildProfilePicker onReturnToStart={returnHome}
              onParentPanel={() => setPage('parent')} onSessionExpired={sessionEnded}
              onSelectProfile={selectProfile} />
          )}

          {page === 'pronunciation' && (
            <PronunciationExercise key={selectedChild?.id ?? 'guest'} onReturnToStart={returnHome}
              childId={selectedChild?.id ?? null} onProfileUnavailable={clearSelectedChild} />
          )}
          {(page === 'reading' || page === 'wordgame') && (
            <ChoiceExercise mode={page} key={`${page}-${selectedChild?.id ?? 'guest'}`}
              childId={selectedChild?.id ?? null} onReturnToStart={returnHome}
              onProfileUnavailable={clearSelectedChild} />
          )}
          {page === 'parent' && (
            <>
              <HomeReturnButton onClick={returnHome} />
              <ExerciseHeading title={t.home.settings} />
              <ParentAccount onSessionEnded={sessionEnded}
                onProfileDeleted={(id) => setSelectedChild((current) => current?.id === id ? null : current)}
                onAuthenticated={() => { setSignedIn(true); setSelectedChild(null); setPage('profiles') }}
                onSelectProfile={selectProfile} />
            </>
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
              <div className="home-active-child">
                <p><ProfileAvatar code={selectedChild.avatar} label={t.avatars[selectedChild.avatar as keyof typeof t.avatars] ?? t.avatars.frog} />{' '}
                  {t.home.trainingAs} <strong>{selectedChild.nickname}</strong></p>
                <button type="button" className="account-mode-button"
                  onClick={() => setPage('profiles')}>{t.buttons.switchProfile}</button>
              </div>
            )}
            {signedIn && !selectedChild && (
              <button type="button" className="exercise-button profile-retro-button"
                onClick={() => setPage('profiles')}>{t.buttons.chooseProfile}</button>
            )}
            {!isDemo && (signedIn ? (
              <ParentSettingsButton onClick={() => setPage('parent')} />
            ) : (
              <button type="button" className="exercise-button parent-retro-button"
                onClick={() => setPage('parent')}>{t.buttons.signIn}</button>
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
            imageLabel={t.home.speakingFrog} onSelect={() => setPage('pronunciation')} />
          <ExerciseCard title={t.home.reading} image={publicAsset('/img/morepastel2.png')} imageViewBox="89 65 898 899"
            imageLabel={t.home.readingFrog} onSelect={() => setPage('reading')} />
          <ExerciseCard title={t.home.wordGame} image={publicAsset('/img/pastelfrog3.png')} imageViewBox="56 68 837 911"
            imageLabel={t.home.cardFrog} onSelect={() => setPage('wordgame')} />
        </nav>
      </div>
      <div className="home-floor" aria-hidden="true" />
    </main>
  )
}

export default App
