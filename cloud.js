/* =========================================================
   Cloud layer: Google sign-in + Firestore database.
   Everything Firebase-related lives in this file.

   Data layout (each person only ever sees their own):
     users/{uid}                 marks that the account is set up
     users/{uid}/nodes/{id}      one document per folder
     users/{uid}/tasks/{id}      one document per task

   save() compares against what the database already has and writes
   only what changed, so two devices can edit different tasks at once.
   ========================================================= */
(() => {
'use strict';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const COLLS = ['nodes', 'tasks'];
const cfg = (window.TRACKER_CONFIG || {}).firebase || {};
const enabled = !!(cfg.apiKey && cfg.projectId && cfg.authDomain);

let h, U, F, auth, db, user = null;
let ready = false, pending = 0, failed = false;
let stops = [];
let base = { nodes: new Map(), tasks: new Map() };   // id -> last known contents

// same contents always give the same text, whatever order the keys come in
const stable = o => JSON.stringify(Object.keys(o).filter(k => o[k] !== undefined).sort().map(k => [k, o[k]]));
const clean = o => JSON.parse(JSON.stringify(o));    // Firestore refuses undefined values
const profileRef = () => F.doc(db, 'users', user.uid);
const itemRef = (coll, id) => F.doc(db, 'users', user.uid, coll, id);

function explain(e) {
  const code = e?.code || '';
  if (code.includes('permission-denied')) return 'The database refused access. Check that the rules from firestore.rules are published in Firebase.';
  if (code.includes('unauthorized-domain')) return `This address (${location.hostname}) is not allowed yet. Add it in Firebase under Authentication, Settings, Authorized domains.`;
  if (code.includes('operation-not-allowed') || code.includes('configuration-not-found')) return 'This way of signing in is not turned on yet. Enable it in Firebase under Authentication, Sign-in method.';
  if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(code)) return 'That email and password do not match. Check them, or create an account if you have not yet.';
  if (code.includes('email-already-in-use')) return 'This email already has an account. Sign in instead, or use “Forgot password” to set a new password.';
  if (code.includes('password-does-not-meet') || code.includes('weak-password')) return 'That password is too easy to guess. Use at least 8 characters.';
  if (code.includes('invalid-email')) return 'That email address does not look right.';
  if (code.includes('too-many-requests')) return 'Too many tries. Wait a few minutes, or reset your password.';
  if (code.includes('admin-restricted')) return 'New accounts are turned off for this tracker.';
  if (code.includes('popup-blocked')) return 'Your browser blocked the sign-in window. Allow pop-ups for this page and try again.';
  if (code.includes('unavailable') || code.includes('network') || code.includes('not-found')) return 'Could not reach your database. Check your internet connection, and that the Firestore database has been created.';
  return e?.message || 'Something went wrong.';
}

function status() {
  if (!h) return;
  h.status(failed ? 'Could not save. Check your connection and reload.'
    : pending ? (navigator.onLine ? 'Saving…' : 'Offline. Changes will sync later.')
    : navigator.onLine ? 'Synced' : 'Offline');
}
window.addEventListener('online', status);
window.addEventListener('offline', status);

async function start(handlers) {
  h = handlers;
  h.gate('loading');
  try {
    let A;
    [A, U, F] = await Promise.all(['app', 'auth', 'firestore'].map(m => import(`${SDK}firebase-${m}.js`)));
    const app = A.initializeApp(cfg);
    auth = U.getAuth(app);
    // keeps a copy on the device, so the tracker opens and works offline
    db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  } catch (e) {
    return h.gate('error', 'Could not load Firebase. Check your internet connection.');
  }
  U.onAuthStateChanged(auth, u => {
    // signed out or switched account in another tab: start clean
    if (ready && u?.uid !== user?.uid) { stops.forEach(f => f()); return location.reload(); }
    user = u;
    u ? open() : h.gate('signin');
  });
}

async function signIn() {
  try { await U.signInWithPopup(auth, new U.GoogleAuthProvider()); }
  catch (e) {
    if (/popup-closed|cancelled-popup/.test(e?.code || '')) return;
    h.gate('signin', explain(e));
  }
}

// On success onAuthStateChanged takes over and opens the tracker.
async function passwordAuth(create, email, password) {
  try { await (create ? U.createUserWithEmailAndPassword : U.signInWithEmailAndPassword)(auth, email, password); }
  catch (e) { h.gate('signin', explain(e)); }
}

async function resetPassword(email) {
  try {
    await U.sendPasswordResetEmail(auth, email);
    h.gate('signin', '', `If ${email} has an account, a reset link is on its way. Check your spam folder too.`);
  } catch (e) { h.gate('signin', explain(e)); }
}

async function open() {
  h.gate('loading');
  try {
    const snap = await F.getDoc(profileRef());
    if (snap.exists()) return listen();
    // only trust "nothing here" when the server itself said so
    if (snap.metadata.fromCache) return h.gate('error', explain({ code: 'unavailable' }));
    h.gate('choose');
  } catch (e) { h.gate('error', explain(e)); }
}

function listen() {
  stops.forEach(f => f());
  const seen = new Set();
  stops = COLLS.map(coll => F.onSnapshot(F.collection(db, 'users', user.uid, coll), snap => {
    const items = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    base[coll] = new Map(items.map(i => [i.id, stable(i)]));
    seen.add(coll);
    h.data(coll, items);
    if (!ready && seen.size === COLLS.length) { ready = true; h.ready(); status(); }
  }, e => h.gate('error', explain(e))));
}

function commit(ops) {
  const done = [];
  for (let i = 0; i < ops.length; i += 400) {          // Firestore allows 500 per batch
    const b = F.writeBatch(db);
    ops.slice(i, i + 400).forEach(op => op(b));
    done.push(b.commit());
  }
  return Promise.all(done);
}

// First sign-in: put the chosen starting data in the empty account.
async function begin(data) {
  h.gate('loading');
  try {
    await commit(COLLS.flatMap(c => data[c].map(x => b => b.set(itemRef(c, x.id), clean(x)))));
    await F.setDoc(profileRef(), { createdAt: Date.now() });   // last, so a failed upload can be retried
    listen();
  } catch (e) { h.gate('error', explain(e)); }
}

function save(data) {
  if (!ready) return;
  const ops = [];
  for (const c of COLLS) {
    const next = new Map(data[c].map(x => [x.id, stable(x)]));
    data[c].forEach(x => {
      if (base[c].get(x.id) === next.get(x.id)) return;
      const copy = clean(x);
      ops.push(b => b.set(itemRef(c, x.id), copy));
    });
    for (const id of base[c].keys()) if (!next.has(id)) ops.push(b => b.delete(itemRef(c, id)));
    base[c] = next;
  }
  if (!ops.length) return;
  pending++; status();
  commit(ops).then(() => { failed = false; }, e => { failed = true; console.error(e); })
    .finally(() => { pending--; status(); });
}

// Returns false if some changes have not reached the database yet (unless forced).
async function leave(force) {
  if (!force) {
    const synced = await Promise.race([F.waitForPendingWrites(db).then(() => true), new Promise(r => setTimeout(r, 4000, false))]);
    if (!synced) return false;
  }
  ready = false;
  stops.forEach(f => f());
  await U.signOut(auth);
  try { await F.terminate(db); await F.clearIndexedDbPersistence(db); } catch (e) { /* another tab still has it open */ }
  return true;
}

window.TrackerCloud = { enabled, start, signIn, passwordAuth, resetPassword, begin, save, leave, isReady: () => ready, user: () => user };
})();
