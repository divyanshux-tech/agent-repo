import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import ChatPage from './pages/ChatPage';
import VoicePage from './pages/VoicePage';
import ItineraryPage from './pages/ItineraryPage';
import VaultPage from './pages/VaultPage';
import { SmartAuthProvider } from './components/auth/AuthProvider';
import ThingsToDoHome from './pages/explore/ThingsToDoHome';
import DestinationPage from './pages/explore/DestinationPage';
import AttractionPage from './pages/explore/AttractionPage';
import StatePage from './pages/explore/StatePage';
import { InterestPage, SavedPage } from './pages/explore/CollectionPages';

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
          {/* Things to do in India: static pages, no API calls */}
          <Route path="/things-to-do" element={<ThingsToDoHome />} />
          <Route path="/things-to-do/saved" element={<SavedPage />} />
          <Route path="/things-to-do/interest/:key" element={<InterestPage />} />
          <Route path="/things-to-do/state/:state" element={<StatePage />} />
          <Route path="/things-to-do/:dest" element={<DestinationPage />} />
          <Route path="/things-to-do/:dest/:attraction" element={<AttractionPage />} />
        </Routes>
      </SmartAuthProvider>
    </BrowserRouter>
  );
}

export default App;
