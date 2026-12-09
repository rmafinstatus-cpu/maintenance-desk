/*
 * Maintenance Desk — Frontend config  (RMA FINANCE PRIVATE LIMITED)
 *
 * 1) FIREBASE: Firebase console → Project settings → Your apps → Web app → "firebaseConfig" yahan paste karein.
 *    (Ye values public hoti hain; data ki suraksha Firestore Rules se hoti hai.)
 * 2) PHOTO_API_URL: Apps Script Web App ka /exec URL (photos Google Drive me save karne ke liye).
 */
window.MD_CONFIG = {
  FIREBASE: {
    apiKey: "AIzaSyA87MNaU2uGqtIFfB952PlJHkR_a7UHkLw",
    authDomain: "maintenance-desk-rma.firebaseapp.com",
    projectId: "maintenance-desk-rma",
    storageBucket: "maintenance-desk-rma.firebasestorage.app",
    messagingSenderId: "970715258255",
    appId: "1:970715258255:web:283c09bce036765fca7ffa",
    measurementId: "G-85CW8FKXYD"
  },
  PHOTO_API_URL: 'https://script.google.com/macros/s/AKfycbwNhabfO8RJK6i41ZmaIxVB8Ky76Z5T-798aCRxI6RJv3EA339hEBbQnQaEv5_zWHfjjA/exec',
  EMAIL_DOMAIN: 'maintenance-desk.app',   // Code.gs me bhi same rakhein
  ORG_NAME: 'RMA FINANCE PRIVATE LIMITED',
  APP_NAME: 'Maintenance Desk'
};
