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
    <SmartAuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/voice" element={<VoicePage />} />
          <Route path="/itinerary" element={<ItineraryPage />} />
          <Route path="/vault" element={<VaultPage />} />
        </Routes>
      </BrowserRouter>
    </SmartAuthProvider>
  );
}

export default App;
