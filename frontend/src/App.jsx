import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { LandingPage } from './pages/LandingPage';
import { NuraAgentDashboard } from './components/agent/NuraAgentDashboard';
import { SmartAuthProvider } from './components/auth/AuthProvider';
import { AuthPage } from './pages/AuthPage';
import { CursorFX } from './components/fx/CursorFX';

function App() {
  return (
    <SmartAuthProvider>
      <BrowserRouter>
        <CursorFX />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/chat" element={<NuraAgentDashboard />} />
        </Routes>
      </BrowserRouter>
    </SmartAuthProvider>
  );
}

export default App;
