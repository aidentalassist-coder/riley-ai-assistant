import admin from 'firebase-admin';

async function test() {
  try {
    admin.initializeApp({
      credential: admin.credential.applicationDefault()
    });
    const db = admin.firestore();
    const doc = await db.collection('config').doc('riley').get();
    console.log("Doc exists:", doc.exists);
  } catch (e) {
    console.error(e);
  }
}
test();

