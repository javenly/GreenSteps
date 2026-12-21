import { useState } from 'react';
import { Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { CheckSquare, Compass, Home, Leaf, ScanBarcode, Trophy, User } from 'lucide-react';
import { FoodScannerModal } from './components/FoodScannerModal';
import { KofiOverlay } from './components/KofiOverlay';
import { useAuth } from './lib/auth';
import { AuthPage } from './pages/AuthPage';
import { ChallengesPage } from './pages/ChallengesPage';
import { HomePage } from './pages/HomePage';
import { OnboardingPage } from './pages/OnboardingPage';
import { ProfilePage } from './pages/ProfilePage';
import { RecommendationsPage } from './pages/RecommendationsPage';
import { SocialPage } from './pages/SocialPage';
import { SurveyPage } from './pages/SurveyPage';

export default function App() {
  const { session, profile, footprint, loading } = useAuth();
  const [scannerOpen, setScannerOpen] = useState(false);

  if (loading) {
    return (
      <div className="app-shell">
        <div className="page-content" style={{ justifyContent: 'center', alignItems: 'center', minHeight: '100dvh' }}>
          <p className="muted">Loading Javenly Green Steps...</p>
        </div>
        <KofiOverlay />
      </div>
    );
  }

  if (!session) {
    return (
      <>
        <AuthPage />
        <KofiOverlay />
      </>
    );
  }

  if (profile && !profile.onboarded) {
    return (
      <>
        <OnboardingPage />
        <KofiOverlay />
      </>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-mark">
          <div className="brand-dot"><Leaf size={15} /></div>
          <span className="brand-name">Javenly Green Steps</span>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setScannerOpen(true)}
            aria-label="Scan food barcode"
          >
            <ScanBarcode size={15} />
            <span>Scan</span>
          </button>
          {profile && (
            <span className="pill pill-green tabular">{profile.points_balance} pts</span>
          )}
        </div>
      </header>

      <main className="page-content">
        <Routes>
          <Route path="/" element={footprint ? <HomePage /> : <Navigate to="/survey" replace />} />
          <Route path="/survey" element={<SurveyPage />} />
          <Route path="/challenges" element={<ChallengesPage />} />
          <Route path="/recommendations" element={<RecommendationsPage />} />
          <Route path="/social" element={<SocialPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/u/:id" element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <nav className="bottom-nav" aria-label="Main navigation">
        <NavLink to="/" end className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Home size={19} />
          <span>Home</span>
        </NavLink>
        <NavLink to="/challenges" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <CheckSquare size={19} />
          <span>Challenges</span>
        </NavLink>
        <NavLink to="/recommendations" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Compass size={19} />
          <span>Advice</span>
        </NavLink>
        <NavLink to="/social" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Trophy size={19} />
          <span>Social</span>
        </NavLink>
        <NavLink to="/profile" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <User size={19} />
          <span>Profile</span>
        </NavLink>
      </nav>

      <KofiOverlay />
      <FoodScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} />
    </div>
  );
}
