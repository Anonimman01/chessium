import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {applyInterfaceTheme, loadUiPreferences} from './chess/uiPreferences';
import {AuthProvider} from './contexts/AuthContext';
import './index.css';

applyInterfaceTheme(loadUiPreferences().interfaceTheme);
registerSW({immediate: true});

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <AuthProvider>
      <App />
    </AuthProvider>
  </BrowserRouter>
);

