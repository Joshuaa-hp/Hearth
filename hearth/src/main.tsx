import React from 'react';
import { createRoot } from 'react-dom/client';
import { checkRuntimeSupport, renderRuntimeFailure } from './platform/runtime';
import { initializeNativeKeyboard } from './platform/native-keyboard';
import './styles/app.css';
import './styles/whole-ledger.css';

const root = document.getElementById('root')!;
const support = checkRuntimeSupport();
if (!support.supported) renderRuntimeFailure(root, support.message);
else
  void initializeNativeKeyboard()
    .then(() => import('./App'))
    .then(({ default: App }) =>
      createRoot(root).render(
        <React.StrictMode>
          <App />
        </React.StrictMode>,
      ),
    )
    .catch(() =>
      renderRuntimeFailure(root, 'Hearth could not start. Reopen the app or reload this page.'),
    );
