import type {
  Countdown,
  CountdownCalendar,
  CountdownRepeat,
  CountdownStyle,
  SubStep,
  Tag,
  Todo,
  RepeatMode,
} from "../types";
import { TAG_COLORS, rolloverRepeats, uid } from "./defaults";

// ---------------- Todo factory helpers ----------------

export interface NewTodoInput {
  title: string;
  estimate: number;
  priority: Todo["priority"];
  tagIds?: string[];
  repeat?: RepeatMode;
}

export function createTodo(input: NewTodoInput, now = Date.now()): Todo {
  return {
    id: uid(),
    title: input.title.trim(),
    done: false,
    estimate: Math.max(1, Math.min(12, input.estimate)),
    completed: 0,
    priority: input.priority,
    tags: [...(input.tagIds ?? [])],
    steps: [],
    repeat: input.repeat ?? "none",
    focusMinutes: 0,
    createdAt: now,
  };
}

export function createStep(todoId: string, title: string): SubStep {
  return { id: uid(), title: title.trim(), done: false };
}

// ---------------- Tag transitions ----------------

export function findOrCreateTag(tags: Tag[], name: string): Tag | null {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const existing = tags.find((t) => t.name.toLowerCase() === trimmed.toLowerCase());
  if (existing) return existing;
  const tag: Tag = {
    id: uid(),
    name: trimmed,
    color: TAG_COLORS[tags.length % TAG_COLORS.length],
  };
  return tag;
}

export function removeTagFromLists(tags: Tag[], todos: Todo[], tagId: string): { tags: Tag[]; todos: Todo[] } {
  return {
    tags: tags.filter((t) => t.id !== tagId),
    todos: todos.map((todo) =>
      todo.tags.includes(tagId)
        ? { ...todo, tags: todo.tags.filter((id) => id !== tagId) }
        : todo,
    ),
  };
}

// ---------------- Step transitions ----------------

export function toggleStepOnTodo(
  todos: Todo[],
  todoId: string,
  stepId: string,
  now = Date.now(),
): Todo[] {
  return todos.map((t) => {
    if (t.id !== todoId) return t;
    const steps = t.steps.map((step) =>
      step.id === stepId ? { ...step, done: !step.done } : step,
    );
    const stepNowDone = steps.find((step) => step.id === stepId)?.done ?? false;
    const allDone = steps.length > 0 && steps.every((step) => step.done);

    if (allDone) return { ...t, steps, done: true, doneAt: now };
    if (!stepNowDone && t.done) return { ...t, steps, done: false, doneAt: undefined };
    return { ...t, steps };
  });
}

export function removeStepFromTodos(todos: Todo[], todoId: string, stepId: string): Todo[] {
  return todos.map((t) =>
    t.id === todoId
      ? { ...t, steps: t.steps.filter((s) => s.id !== stepId) }
      : t,
  );
}

export function reorderSteps(todos: Todo[], todoId: string, from: number, to: number): Todo[] {
  return todos.map((t) => {
    if (t.id !== todoId) return t;
    if (from === to || from < 0 || to < 0 || from >= t.steps.length || to >= t.steps.length) {
      return t;
    }
    const steps = [...t.steps];
    const [moved] = steps.splice(from, 1);
    steps.splice(to, 0, moved);
    return { ...t, steps };
  });
}

// ---------------- Todo list transitions ----------------

export function toggleDone(todos: Todo[], id: string, now = Date.now()): Todo[] {
  return todos.map((t) => {
    if (t.id !== id) return t;
    const done = !t.done;
    const steps =
      t.steps.length > 0 ? t.steps.map((step) => ({ ...step, done })) : t.steps;
    return { ...t, done, doneAt: done ? now : undefined, steps };
  });
}

export function removeTodoFromList(todos: Todo[], id: string): Todo[] {
  return todos.filter((t) => t.id !== id);
}

export function clearCompletedTodos(todos: Todo[]): Todo[] {
  return todos.filter((t) => !t.done);
}

export function updateTodoInList(
  todos: Todo[],
  id: string,
  patch: Partial<Omit<Todo, "id">>,
): Todo[] {
  return todos.map((t) => (t.id === id ? { ...t, ...patch } : t));
}

// ---------------- Countdowns ----------------

export interface NewCountdownInput {
  title: string;
  date: string;
  color: string;
  note?: string;
  repeat: CountdownRepeat;
  intervalDays?: number;
  style: CountdownStyle;
  subtitleEn?: string;
  calendar?: CountdownCalendar;
  leapMonth?: boolean;
}

export function createCountdown(input: NewCountdownInput, now = Date.now()): Countdown | null {
  const trimmed = input.title.trim();
  if (!trimmed || !input.date) return null;
  return {
    id: uid(),
    title: trimmed,
    date: input.date,
    color: input.color,
    note: input.note?.trim() || undefined,
    pinned: false,
    repeat: input.repeat,
    intervalDays: input.intervalDays,
    style: input.style,
    subtitleEn: input.subtitleEn?.trim() || undefined,
    calendar: input.calendar ?? "solar",
    leapMonth: input.calendar === "lunar" ? input.leapMonth === true : undefined,
    createdAt: now,
  };
}

export function updateCountdownInList(
  countdowns: Countdown[],
  id: string,
  patch: Partial<Omit<Countdown, "id">>,
): Countdown[] {
  return countdowns.map((c) => {
    if (c.id !== id) return c;
    const next = { ...c, ...patch };
    if (patch.note !== undefined) next.note = patch.note.trim() || undefined;
    return next;
  });
}

export function removeCountdownFromList(countdowns: Countdown[], id: string): Countdown[] {
  return countdowns.filter((c) => c.id !== id);
}

export function toggleCountdownPinned(countdowns: Countdown[], id: string): Countdown[] {
  return countdowns.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c));
}

export function reorderCountdowns(countdowns: Countdown[], ids: string[]): Countdown[] {
  const position = new Map(ids.map((id, index) => [id, index]));
  return countdowns.map((c) =>
    position.has(c.id) ? { ...c, order: position.get(c.id) } : c,
  );
}

export { rolloverRepeats };
