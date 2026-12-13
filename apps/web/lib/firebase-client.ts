import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInAnonymously, type User } from "firebase/auth";
import { collection, connectFirestoreEmulator, deleteDoc, doc, getFirestore, onSnapshot, setDoc, writeBatch } from "firebase/firestore";
import { BiometricReading, HealthSnapshot, Task } from "@cadence/shared";
import { stripUndefined, type TaskRepository } from "./task-repository";

/** Next solo sustituye `process.env.NEXT_PUBLIC_X` escrito literalmente: no se puede leer con `readClientEnv`. */
function firebaseApp(): FirebaseApp {
  if (getApps().length > 0) return getApp();
  return initializeApp({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  });
}

export const useEmulators = process.env.NEXT_PUBLIC_FIREBASE_EMULATORS === "true";
let emulatorConfigured = false;

function firebaseClients() {
  const app = firebaseApp();
  const auth = getAuth(app);
  const db = getFirestore(app);
  if (useEmulators && !emulatorConfigured) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
    emulatorConfigured = true;
  }
  return { auth, db };
}

export function cadenceAuth() {
  return firebaseClients().auth;
}

let anonymousSignIn: Promise<unknown> | undefined;

export function watchUser(onUser: (user: User | null) => void, onError: (error: Error) => void): () => void {
  const auth = cadenceAuth();
  let listening = true;
  const stop = onAuthStateChanged(
    auth,
    (user) => {
      onUser(user);
      if (user) return;
      anonymousSignIn ??= signInAnonymously(auth).finally(() => { anonymousSignIn = undefined; });
      void anonymousSignIn.catch((error: Error) => {
        if (listening) onError(error);
      });
    },
    onError,
  );
  return () => {
    listening = false;
    stop();
  };
}

export function watchUid(onUid: (uid: string | undefined) => void, onError: (error: Error) => void) {
  return watchUser((user) => onUid(user?.uid), onError);
}

export function simulatorRepository(uid: string) {
  const { db, auth } = firebaseClients();
  const reading = doc(db, "users", uid, "readings", "simulator");
  return {
    publish(value: BiometricReading) {
      if (auth.currentUser?.uid !== uid) return Promise.reject(new Error("La cuenta ha cambiado."));
      return setDoc(reading, BiometricReading.parse(value));
    },
    subscribe(onReading: (reading: BiometricReading) => void, onError: (error: Error) => void) {
      return onSnapshot(reading, { includeMetadataChanges: true }, (snap) => {
        if (snap.metadata.hasPendingWrites || auth.currentUser?.uid !== uid) return;
        const parsed = BiometricReading.safeParse(snap.data());
        if (parsed.success && parsed.data.source === "simulator") onReading(parsed.data);
      }, onError);
    },
  };
}

/** Tareas en `users/{uid}/tasks`. Los documentos que no cumplen `Task` se ignoran al leer. */
export function createFirestoreRepository(uid: string): TaskRepository {
  const { db, auth } = firebaseClients();
  const tasks = collection(db, "users", uid, "tasks");
  function requireOwner() {
    if (auth.currentUser?.uid !== uid) throw new Error("La cuenta ha cambiado.");
  }
  return {
    async saveMany(list) {
      requireOwner();
      const batch = writeBatch(db);
      for (const t of list) batch.set(doc(tasks, t.id), stripUndefined(t));
      await batch.commit();
    },
    async put(task) {
      requireOwner();
      await setDoc(doc(tasks, task.id), stripUndefined(task));
    },
    async remove(id) {
      requireOwner();
      await deleteDoc(doc(tasks, id));
    },
    subscribe(onTasks, onError) {
      return onSnapshot(
        tasks,
        (snap) => {
          if (auth.currentUser?.uid !== uid) return;
          onTasks(snap.docs.flatMap((d) => {
            const parsed = Task.safeParse(d.data());
            return parsed.success && parsed.data.id === d.id ? [parsed.data] : [];
          }));
        },
        onError,
      );
    },
  };
}

export function watchHealth(uid: string, onValue: (value: HealthSnapshot | undefined) => void, onError: (error: Error) => void) {
  const { db, auth } = firebaseClients();
  return onSnapshot(doc(db, "users", uid, "readings", "google-health"), (snapshot) => {
    if (auth.currentUser?.uid !== uid) return;
    const parsed = HealthSnapshot.safeParse(snapshot.data());
    onValue(parsed.success ? parsed.data : undefined);
  }, onError);
}

export function watchLive(uid: string, receive: (data: unknown) => void) {
  const { db, auth } = firebaseClients();
  return onSnapshot(doc(db, "users", uid, "live", "current"), { includeMetadataChanges: true },
    snap => receive(auth.currentUser?.uid === uid && !snap.metadata.fromCache ? snap.data() : undefined),
    () => receive(undefined));
}
