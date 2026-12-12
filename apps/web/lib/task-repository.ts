import { Task } from "@cadence/shared";

/** Acceso a las tareas del usuario. La web usa Firestore; los tests, una versión en memoria. */
export interface TaskRepository {
  /** Escribe todas las tareas de una vez o ninguna. */
  saveMany(tasks: Task[]): Promise<void>;
  /** Reemplaza la tarea completa. */
  put(task: Task): Promise<void>;
  remove(id: string): Promise<void>;
  /** Avisa con la lista completa en cada cambio. Devuelve la función para dejar de escuchar. */
  subscribe(onTasks: (tasks: Task[]) => void, onError: (error: Error) => void): () => void;
}

/** Firestore no admite `undefined`: quita las claves sin valor. */
export function stripUndefined<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

/** Repositorio en memoria (tests). `failNext` hace fallar la siguiente escritura. */
export function createMemoryRepository(initial: Task[] = []) {
  const tasks = new Map(initial.map((t) => [t.id, t]));
  const listeners = new Set<(tasks: Task[]) => void>();
  const state = { failNext: undefined as Error | undefined, saveCalls: 0, batchSizes: [] as number[] };
  const emit = () => listeners.forEach((l) => l([...tasks.values()]));
  const guard = () => {
    const error = state.failNext;
    state.failNext = undefined;
    if (error) throw error;
  };
  const repo: TaskRepository = {
    async saveMany(list) {
      state.saveCalls += 1;
      await Promise.resolve();
      guard();
      state.batchSizes.push(list.length);
      for (const t of list) tasks.set(t.id, Task.parse(t));
      emit();
    },
    async put(task) {
      guard();
      tasks.set(task.id, Task.parse(task));
      emit();
    },
    async remove(id) {
      guard();
      tasks.delete(id);
      emit();
    },
    subscribe(onTasks) {
      listeners.add(onTasks);
      onTasks([...tasks.values()]);
      return () => listeners.delete(onTasks);
    },
  };
  return Object.assign(repo, { state, tasks });
}
