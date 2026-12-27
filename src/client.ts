import { AiConnect } from '@tensorpass/aiconnect';

// Free answers go to free models that may train on the question. A scan is private, so they are turned off and the
// visitor always answers with an account of their own.
export const client = new AiConnect({
  siteKey: import.meta.env.VITE_TENSORPASS_SITE_KEY || undefined,
  freeAnswers: false,
  signInCallback: '/aiconnect.html',
});
