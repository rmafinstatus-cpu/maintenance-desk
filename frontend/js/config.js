/*
 * Maintenance Desk — Frontend config  (RMA FINANCE PRIVATE LIMITED)
 *
 * 1) FIREBASE: Firebase console → Project settings → Your apps → Web app → "firebaseConfig" yahan paste karein.
 *    (Ye values public hoti hain; data ki suraksha Firestore Rules se hoti hai.)
 * 2) PHOTO_API_URL: Apps Script Web App ka /exec URL (photos Google Drive me save karne ke liye).
 */
window.MD_CONFIG = {
  FIREBASE: {
    apiKey: 'PASTE_API_KEY',
    authDomain: 'PASTE_PROJECT_ID.firebaseapp.com',
    projectId: 'PASTE_PROJECT_ID',
    storageBucket: 'PASTE_PROJECT_ID.firebasestorage.app',
    messagingSenderId: 'PASTE_SENDER_ID',
    appId: 'PASTE_APP_ID'
  },
  PHOTO_API_URL: 'https://script.google.com/macros/s/PASTE_DEPLOYMENT_ID/exec',
  EMAIL_DOMAIN: 'maintenance-desk.app',   // Code.gs me bhi same rakhein
  ORG_NAME: 'RMA FINANCE PRIVATE LIMITED',
  APP_NAME: 'Maintenance Desk'
};
