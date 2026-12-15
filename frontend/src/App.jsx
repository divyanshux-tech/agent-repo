import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import ChatPage from './pages/ChatPage';
import VoicePage from './pages/VoicePage';
import ItineraryPage from './pages/ItineraryPage';
import VaultPage from './pages/VaultPage';
import { SmartAuthProvider } from './components/auth/AuthProvider';

function App() {
  return (
    <BrowserRouter>
      <SmartAuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          {/* "/auth/*": Clerk's sign-in steps (verify email, factor two) live under it */}
          <Route path="/auth/*" element={<AuthPage />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/voice" element={<VoicePage />} />
          <Route path="/itinerary" element={<ItineraryPage />} />
          <Route path="/vault" element={<VaultPage />} />
        </Routes>
      </SmartAuthProvider>
    </BrowserRouter>
  );
}

export default App;
