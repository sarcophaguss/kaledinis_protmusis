// =====================================================================
//  FIREBASE KONFIGŪRACIJA
// ---------------------------------------------------------------------
//  KAIP GAUTI RAKTUS:
//   1. Eikite į https://console.firebase.google.com ir sukurkite projektą.
//   2. Build → Realtime Database → „Create database“ (pvz. regionas europe-west1).
//   3. Project settings (⚙) → General → „Your apps“ → spauskite „</>“ (Web app)
//      ir užregistruokite programėlę (Hosting žymėti nebūtina).
//   4. Nukopijuokite rodomą `firebaseConfig` objektą ir ĮKLIJUOKITE jo reikšmes
//      ŽEMIAU vietoje placeholder'ių. Būtinai turi būti `databaseURL` laukas!
//   5. Realtime Database → Rules: įklijuokite taisykles iš `database.rules.json`.
//
//  Kol placeholder'iai nepakeisti, aplikacija veikia DEMO režimu: būsena laikoma
//  naršyklės localStorage (TV ir pulteliai veikia tik tame pačiame kompiuteryje,
//  skirtinguose skirtukuose). Priverstinai DEMO galima įjungti adresu `?demo`.
// =====================================================================

export const firebaseConfig = {
  apiKey: "AIzaSyA9Wf0Pw7uSNMnV7qPpynhqtR03GWJEihc",
  authDomain: "protmusis-76188.firebaseapp.com",
  databaseURL: "https://protmusis-76188-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "protmusis-76188",
  storageBucket: "protmusis-76188.firebasestorage.app",
  messagingSenderId: "734952302124",
  appId: "1:734952302124:web:301bfae5c2ba4ef0441389"
};

// ---------------------------------------------------------------------
//  Toliau nieko keisti nereikia.
// ---------------------------------------------------------------------
const FIREBASE_VERSION = "10.12.0";
const CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;

export const isConfigured = !Object.values(firebaseConfig)
  .some((v) => /ĮKLIJUOKITE|JUSU-PROJEKTAS/.test(String(v)));

const forceDemo = new URLSearchParams(location.search).has("demo");

let api;
let db;
let loadError = null;
let demo = !isConfigured || forceDemo;

try {
  if (!demo) {
    // Oficialūs Firebase ES Modules iš CDN
    const appMod = await import(`${CDN}/firebase-app.js`);
    api = await import(`${CDN}/firebase-database.js`);
    const app = appMod.initializeApp(firebaseConfig);
    db = api.getDatabase(app);
  }
} catch (err) {
  console.error("Nepavyko įkelti Firebase:", err);
  loadError = err;
  demo = true;
}

if (demo) {
  api = await import("./local-db.js");
  db = api.getDatabase();
}

export const DEMO_MODE = demo;
export { db, loadError };

// Duomenų bazės funkcijos (vienodas API tiek Firebase, tiek DEMO režimui)
export const {
  ref,
  child,
  onValue,
  set,
  update,
  get,
  remove,
  runTransaction,
  serverTimestamp,
  onDisconnect
} = api;

/** Pagrindinė žaidimo būsenos šaka */
export const GAME_PATH = "game";
export const gameRef = (sub = "") => ref(db, sub ? `${GAME_PATH}/${sub}` : GAME_PATH);
