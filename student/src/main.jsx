import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AccessibilityProvider } from './context/AccessibilityContext';
import { SnowProvider } from './context/SnowContext';
import './index.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename="/student">
      <ThemeProvider>
        <SnowProvider>
          <AccessibilityProvider>
            <App />
          </AccessibilityProvider>
        </SnowProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>,
);
