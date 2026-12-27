import { AiConnectProvider } from '@tensorpass/aiconnect-react';
import '@tensorpass/aiconnect-react/styles.css';
import { createRoot } from 'react-dom/client';
import { client } from './client.ts';
import { App } from './ui/App.tsx';
import './ui/app.css';

createRoot(document.getElementById('root')!).render(
  <AiConnectProvider client={client} locale="en"><App /></AiConnectProvider>,
);
