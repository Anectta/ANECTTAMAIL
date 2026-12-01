import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { QuickComposeView } from './components/QuickComposeView';
import { NotificationPopupView } from './components/NotificationPopupView';
import { SplashScreenView } from './components/SplashScreenView';
import { themeService } from './services/themeService';
import { ErrorBoundary, reportRendererError } from './components/ErrorBoundary';
import './index.css';

// Inicializa a skin/tema salvo
themeService.init();

// Erros fora do desenho da tela (ações, promessas) também vão para o registro (renderer-errors.log)
window.addEventListener('error', (e) => reportRendererError('janela', e.error || e.message));
window.addEventListener('unhandledrejection', (e) => reportRendererError('promessa', e.reason));

console.log('Anectta MAIL: React mounting to DOM...');
const rootElement = document.getElementById('root');

const isSplash = window.location.hash === '#splash';
const isClosingSplash = window.location.hash === '#closing';
const isQuickCompose = window.location.hash === '#quick-compose';
const isNotifier = window.location.hash === '#notifier';

if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      {isSplash ? (
        <SplashScreenView />
      ) : isClosingSplash ? (
        <SplashScreenView mode="closing" />
      ) : isNotifier ? (
        <NotificationPopupView />
      ) : isQuickCompose ? (
        <QuickComposeView />
      ) : (
        <ErrorBoundary name="app" variant="screen">
          <App />
        </ErrorBoundary>
      )}
    </React.StrictMode>
  );
  console.log('Anectta MAIL: React successfully rendered!');
} else {
  console.error('Anectta MAIL: Root element not found!');
}
