import admin from 'firebase-admin';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serviceAccount = path.join(__dirname, 'service-account.json');

async function checkEmailStatus() {
  try {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
    const db = admin.firestore();
    const snap = await db.collection('config').doc('email').get();
    if (snap.exists) {
      console.log("--- Current Firestore Email Config ---");
      const data = snap.data();
      console.log(JSON.stringify(data, null, 2));
    } else {
      console.log("Document config/email not found.");
    }
  } catch (e) {
    console.error("Error connecting to Firebase:", e);
  }
}

checkEmailStatus();
