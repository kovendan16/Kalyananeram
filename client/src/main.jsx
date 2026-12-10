import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { OptionsProvider } from './context/OptionsContext';
import App from './App';
import { TopProgress } from './components/TopProgress';
import './index.css';
import { initPwa } from './lib/pwa';

initPwa();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <TopProgress />
    <BrowserRouter>
      <OptionsProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </OptionsProvider>
    </BrowserRouter>
  </StrictMode>
);
