// Google login + cloud save on Firebase (Auth + Firestore doc saves/{uid}). Loaded lazily, only if configured.
import { FIREBASE } from '../data/online';
import { normalize } from '../game/save';
import type { Save } from '../sim/types';

export interface CloudUser { uid: string; name: string; photo: string | null }
export const cloudOn = !!FIREBASE;

type Fb = {
  auth: import('firebase/auth').Auth;
  db: import('firebase/firestore').Firestore;
  A: typeof import('firebase/auth');
  F: typeof import('firebase/firestore');
};
let fb: Promise<Fb> | null = null;

function load(): Promise<Fb> {
  fb ??= (async () => {
    const [{ initializeApp }, A, F] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
    const app = initializeApp(FIREBASE!);
    return { auth: A.getAuth(app), db: F.getFirestore(app), A, F };
  })();
  return fb;
}

/** Calls back with the signed-in user (or null) now and on every change. */
export async function watchUser(cb: (u: CloudUser | null) => void) {
  if (!cloudOn) { cb(null); return; }
  const { auth, A } = await load();
  A.onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, name: u.displayName ?? 'שף', photo: u.photoURL } : null));
}

export async function signIn() {
  const { auth, A } = await load();
  await A.signInWithPopup(auth, new A.GoogleAuthProvider());
}
export async function signOut() { const { auth, A } = await load(); await A.signOut(auth); }

export async function loadCloud(uid: string): Promise<Save | null> {
  const { db, F } = await load();
  const snap = await F.getDoc(F.doc(db, 'saves', uid));
  return snap.exists() ? normalize(snap.data().save as Save) : null;
}

let last = '';
export async function saveCloud(uid: string, s: Save) {
  const json = JSON.stringify(s);
  if (json === last) return; // nothing changed since the last write
  last = json;
  const { db, F } = await load();
  await F.setDoc(F.doc(db, 'saves', uid), { save: JSON.parse(json), updated: F.serverTimestamp() });
}
