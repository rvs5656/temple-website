import { firebaseConfig, firebaseConfigured } from './firebase-config.js';

const firebaseVersion = '11.10.0';
const sdk = `https://www.gstatic.com/firebasejs/${firebaseVersion}`;

let services;

export async function getFirebase() {
  if (!firebaseConfigured) {
    throw new Error('Firebase is not configured. Update firebase-config.js first.');
  }
  if (services) return services;

  const [appSdk, authSdk, firestoreSdk] = await Promise.all([
    import(`${sdk}/firebase-app.js`),
    import(`${sdk}/firebase-auth.js`),
    import(`${sdk}/firebase-firestore.js`),
  ]);
  const app = appSdk.initializeApp(firebaseConfig);
  services = {
    auth: authSdk.getAuth(app),
    googleProvider: new authSdk.GoogleAuthProvider(),
    authSdk,
    firestoreSdk,
    db: firestoreSdk.getFirestore(app),
  };
  return services;
}
