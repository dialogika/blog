/**
 * Dialogika — Konfigurasi Firebase Web
 * =====================================
 * Config dari Firebase Console:
 *   Project Settings (ikon gerigi) → General → Your apps → SDK setup and configuration
 *
 * Nilai apiKey memang aman ditaruh di frontend (bukan rahasia).
 * Keamanan data diatur lewat Firestore Rules & Storage Rules, bukan lewat file ini.
 *
 * Proyek yang dipakai: dialogika-blog
 */
window.DIALOGIKA_FIREBASE_CONFIG = {
  apiKey: "AIzaSyA8ohlgWGptgf7CFj6_h8Pk6lo5uMzgaLs",
  authDomain: "dialogika-blog.firebaseapp.com",
  projectId: "dialogika-blog",
  storageBucket: "dialogika-blog.firebasestorage.app",
  messagingSenderId: "280856741516",
  appId: "1:280856741516:web:9494433e300dc2715c9da9",
};
