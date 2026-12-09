import React from 'react';
import { DesktopStudio } from './components/DesktopStudio';
import { MobileController } from './components/MobileController';

export function App() {
  const params = new URLSearchParams(window.location.search);
  const hostId = params.get('host');

  if (hostId) {
    return <MobileController hostId={hostId} />;
  }

  return <DesktopStudio />;
}

export default App;
