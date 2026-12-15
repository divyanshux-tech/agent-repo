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
import DestinationsPage from './pages/site/DestinationsPage';
import GuidePage from './pages/site/GuidePage';
import Tours360Page from './pages/site/Tours360Page';
import ChecklistPage from './pages/site/ChecklistPage';
import LocalInsightsPage from './pages/site/LocalInsightsPage';
import VoiceAgentPage from './pages/site/VoiceAgentPage';
import FeaturesPage from './pages/site/FeaturesPage';
import SafetyPage from './pages/site/SafetyPage';
import PlanTripPage from './pages/site/PlanTripPage';
import SafarnamaPage from './pages/site/SafarnamaPage';
import SafarnamaView from './pages/site/SafarnamaView';
import HiddenGemsPage from './pages/gems/HiddenGemsPage';
import ShareGemPage from './pages/gems/ShareGemPage';
import GemPage from './pages/gems/GemPage';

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
          {/* explainer pages the site nav links to */}
          <Route path="/destinations" element={<DestinationsPage />} />
          <Route path="/360-guide" element={<GuidePage />} />
          <Route path="/360" element={<Tours360Page />} />
          <Route path="/checklist" element={<ChecklistPage />} />
          <Route path="/local-insights" element={<LocalInsightsPage />} />
          <Route path="/voice-agent" element={<VoiceAgentPage />} />
          <Route path="/features" element={<FeaturesPage />} />
          {/* hidden gems shared by travellers (also read by the chat + voice agents) */}
          <Route path="/hidden-gems" element={<HiddenGemsPage />} />
          <Route path="/hidden-gems/share" element={<ShareGemPage />} />
          <Route path="/hidden-gems/:slug" element={<GemPage />} />
          <Route path="/safety" element={<SafetyPage />} />
          <Route path="/plan-trip" element={<PlanTripPage />} />
          <Route path="/safarnama" element={<SafarnamaPage />} />
          <Route path="/safarnama/:id" element={<SafarnamaView />} />
        </Routes>
      </SmartAuthProvider>
    </BrowserRouter>
  );
}

export default App;
