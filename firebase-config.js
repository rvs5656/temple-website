// Copy your Firebase web app settings from Firebase Console > Project settings.
// These public project identifiers are safe to include in a static website.
// Never add service-account keys, private keys, or server credentials here.
export const firebaseConfig = {
  apiKey: 'AIzaSyAms-SmhvFazNeATfx-QmkArE0Qx5Zgclw',
  authDomain: 'temple-website-fd4ab.firebaseapp.com',
  projectId: 'temple-website-fd4ab',
  storageBucket: 'temple-website-fd4ab.firebasestorage.app',
  messagingSenderId: '310856476845',
  appId: '1:310856476845:web:729021e08bca364b523e24',
};

// Use the same exact, lowercase email in firebase-firestore.rules.
export const OWNER_EMAIL = 'rvs5656@gmail.com';

export const firebaseConfigured = Object.values(firebaseConfig).every(
  (value) => value && !value.startsWith('REPLACE_WITH'),
);
