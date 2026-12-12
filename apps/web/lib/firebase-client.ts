import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { getAuth, onAuthStateChanged, signInAnonymously } from "firebase/auth";
import { collection, deleteDoc, doc, getFirestore, onSnapshot, setDoc, writeBatch } from "firebase/firestore";
import { Task } from "@cadence/shared";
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

/** Inicia sesión anónima (si no hay) y avisa con el `uid`. Devuelve la función para dejar de escuchar. */
export function watchUid(onUid: (uid: string | undefined) => void, onError: (error: Error) => void): () => void {
  const auth = getAuth(firebaseApp());
  const stop = onAuthStateChanged(
    auth,
    (user) => {
      if (user) onUid(user.uid);
      else signInAnonymously(auth).catch((e: unknown) => onError(e instanceof Error ? e : new Error(String(e))));
    },
    onError,
  );
  return stop;
}

/** Tareas en `users/{uid}/tasks`. Los documentos que no cumplen `Task` se ignoran al leer. */
export function createFirestoreRepository(uid: string): TaskRepository {
  const db = getFirestore(firebaseApp());
  const tasks = collection(db, "users", uid, "tasks");
  return {
    async saveMany(list) {
      const batch = writeBatch(db);
      for (const t of list) batch.set(doc(tasks, t.id), stripUndefined(t));
      await batch.commit();
    },
    async put(task) {
      await setDoc(doc(tasks, task.id), stripUndefined(task));
    },
    async remove(id) {
      await deleteDoc(doc(tasks, id));
    },
    subscribe(onTasks, onError) {
      return onSnapshot(
        tasks,
        (snap) => {
          const parsed = snap.docs.map((d) => Task.safeParse(d.data()));
          onTasks(parsed.flatMap((r) => (r.success ? [r.data] : [])));
        },
        onError,
      );
    },
  };
}
