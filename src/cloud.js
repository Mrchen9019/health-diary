// 雲端：Firebase 登入 + Firestore（離線時先存在裝置，連上網路自動上傳）
import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, onSnapshot, setDoc, deleteField, terminate, clearIndexedDbPersistence } from 'firebase/firestore';
let auth, db, uid;
export function start(config, onUser) {
  const app = initializeApp(config);
  auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
  auth.languageCode = 'zh-TW';
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  onAuthStateChanged(auth, u => { uid = u?.uid; onUser(u); });
}
export const signIn = (e, p) => signInWithEmailAndPassword(auth, e, p);
export const signUp = (e, p) => createUserWithEmailAndPassword(auth, e, p);
export const forgot = e => sendPasswordResetEmail(auth, e);
export async function leave() { await signOut(auth); await terminate(db); await clearIndexedDbPersistence(db).catch(console.error); }
export function watch(onDays, onSettings, onError) {
  const a = onSnapshot(collection(db, 'users', uid, 'days'), { includeMetadataChanges: true }, q => onDays(q.docs.map(d => [d.id, d.data()]), q.metadata), onError);
  const b = onSnapshot(doc(db, 'users', uid, 'meta', 'settings'), { includeMetadataChanges: true }, d => onSettings(d.data(), d.metadata), onError);
  return () => { a(); b(); };
}
// 每一筆是一個獨立欄位，兩台裝置同時離線新增也不會互相蓋掉
export function writeDay(day, put, del, kg) {
  const e = { ...put }; for (const id of del) e[id] = deleteField();
  const data = {}; if (Object.keys(e).length) data.e = e; if (kg !== undefined) data.kg = kg;
  return setDoc(doc(db, 'users', uid, 'days', day), data, { merge: true });
}
export const writeSettings = c => setDoc(doc(db, 'users', uid, 'meta', 'settings'), c);
