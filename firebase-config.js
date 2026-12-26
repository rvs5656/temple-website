// Copy your Firebase web app settings from Firebase Console > Project settings.
// These public project identifiers are safe to include in a static website.
// Never add service-account keys, private keys, or server credentials here.
export const firebaseConfig = {
  apiKey: 'REPLACE_WITH_FIREBASE_WEB_API_KEY',
  authDomain: 'REPLACE_WITH_PROJECT_ID.firebaseapp.com',
  projectId: 'REPLACE_WITH_PROJECT_ID',
  storageBucket: 'REPLACE_WITH_PROJECT_ID.firebasestorage.app',
  messagingSenderId: 'REPLACE_WITH_MESSAGING_SENDER_ID',
  appId: 'REPLACE_WITH_FIREBASE_APP_ID',
};

// Use the same exact, lowercase email in firebase-firestore.rules.
export const OWNER_EMAIL = 'REPLACE_WITH_OWNER_EMAIL';

export const firebaseConfigured = Object.values(firebaseConfig).every(
  (value) => value && !value.startsWith('REPLACE_WITH'),
);
