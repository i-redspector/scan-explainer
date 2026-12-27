import { AiConnect } from '@tensorpass/aiconnect';
import { AiConnectProvider } from '@tensorpass/aiconnect-react';
import '@tensorpass/aiconnect-react/styles.css';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App.tsx';
import './ui/app.css';

// Free answers go to free models that may train on the question. A scan is private, so they are turned off and the
// visitor always answers with an account of their own.
const client = new AiConnect({
  siteKey: import.meta.env.VITE_TENSORPASS_SITE_KEY || undefined,
  freeAnswers: false,
  signInCallback: '/aiconnect.html',
});

createRoot(document.getElementById('root')!).render(
  <AiConnectProvider client={client} locale="en"><App /></AiConnectProvider>,
);
