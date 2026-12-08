// Google login + cloud save on Firebase (Auth + Firestore doc saves/{uid}). Loaded lazily, only if configured.
import { FIREBASE } from '../data/online';
import { makeTruck, normalize, normTrucks, type Trucks } from '../game/save';
import { normBoard } from '../game/board';
import type { StageResult } from '../sim/types';

export interface CloudUser { uid: string; name: string; photo: string | null; email: string; verified: boolean }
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
  A.onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, name: u.displayName ?? 'שף', photo: u.photoURL, email: (u.email ?? '').toLowerCase(), verified: u.emailVerified } : null));
}

export async function signIn() {
  const { auth, A } = await load();
  await A.signInWithPopup(auth, new A.GoogleAuthProvider());
}
export async function signOut() { const { auth, A } = await load(); await A.signOut(auth); }

/** The account's trucks (doc saves/{uid}); an older doc with one save becomes the first truck. */
export async function loadCloud(uid: string): Promise<(Trucks & { board: StageResult[] }) | null> {
  const { db, F } = await load();
  const snap = await F.getDoc(F.doc(db, 'saves', uid));
  if (!snap.exists()) return null;
  const d = snap.data(), board = normBoard(d.board); // the leaderboard's stages (field `board`)
  if (d.trucks) return { ...normTrucks(d), board };
  const old = normalize(d.save);
  return old ? { trucks: [{ ...makeTruck('המשאית הראשונה', 4), id: 'first', save: old }], deleted: [], board } : null;
}

let last = '';
export async function saveCloud(uid: string, T: Trucks) {
  const json = JSON.stringify(T);
  if (json === last) return; // nothing changed since the last write
  last = json;
  const { db, F } = await load();
  await F.setDoc(F.doc(db, 'saves', uid), { ...JSON.parse(json), updated: F.serverTimestamp() }, { merge: true }); // merge: the `board` field stays
}

/** The leaderboard's stages, into the same doc (only this field; written once per stage). */
let lastBoard = '';
export async function saveBoardCloud(uid: string, board: StageResult[]) {
  const json = JSON.stringify(board);
  if (json === lastBoard) return;
  lastBoard = json;
  const { db, F } = await load();
  await F.setDoc(F.doc(db, 'saves', uid), { board: JSON.parse(json) }, { merge: true });
}

// ------------------------------------------------------------ admins
// The owner is fixed (only a hash of the address is in the code). Other admins: docs admins/{email}, which only
// admins can write (Firestore rules) and each signed-in user can read for their own address.
const OWNER_SHA256 = '6b8626b254d97cb0dc01f56029abc7abdef3970048c91128372a16eb24910923';
async function sha256(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export async function isOwner(u: CloudUser | null) { return !!u && u.verified && (await sha256(u.email)) === OWNER_SHA256; }
export async function isAdmin(u: CloudUser | null): Promise<boolean> {
  if (!u || !u.verified || !u.email) return false;
  if (await isOwner(u)) return true;
  try { const { db, F } = await load(); return (await F.getDoc(F.doc(db, 'admins', u.email))).exists(); }
  catch { return false; }
}
export async function listAdmins(): Promise<string[]> {
  const { db, F } = await load();
  const q = await F.getDocs(F.collection(db, 'admins'));
  return q.docs.map((d) => d.id).sort();
}
export async function addAdmin(email: string, by: string) {
  const { db, F } = await load();
  await F.setDoc(F.doc(db, 'admins', email.trim().toLowerCase()), { by, added: F.serverTimestamp() });
}
export async function removeAdmin(email: string) {
  const { db, F } = await load();
  await F.deleteDoc(F.doc(db, 'admins', email));
}
