import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import App from './App.tsx';
import {applyInterfaceTheme, loadUiPreferences} from './chess/uiPreferences';
import {AuthProvider} from './contexts/AuthContext';
import './index.css';

applyInterfaceTheme(loadUiPreferences().interfaceTheme);

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <AuthProvider>
      <App />
    </AuthProvider>
  </BrowserRouter>
);

