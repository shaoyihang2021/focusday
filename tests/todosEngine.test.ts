import test from "node:test";
import assert from "node:assert/strict";
import {
  clearCompletedTodos,
  createCountdown,
  createStep,
  createTodo,
  findOrCreateTag,
  removeCountdownFromList,
  removeStepFromTodos,
  removeTagFromLists,
  removeTodoFromList,
  reorderCountdowns,
  reorderSteps,
  toggleCountdownPinned,
  toggleDone,
  toggleStepOnTodo,
  updateCountdownInList,
  updateTodoInList,
} from "../src/store/todosEngine.ts";
import type { Countdown, Todo } from "../src/types.ts";
import { TAG_COLORS } from "../src/store/defaults.ts";

const todo = (overrides: Partial<Todo> = {}): Todo => ({
  id: "t1",
  title: "任务",
  done: false,
  estimate: 2,
  completed: 0,
  priority: 1,
  tags: [],
  steps: [],
  repeat: "none",
  focusMinutes: 0,
  createdAt: 1,
  ...overrides,
});

const countdown = (overrides: Partial<Countdown> = {}): Countdown => ({
  id: "c1",
  title: "事件",
  date: "2030-01-01",
  color: "#000000",
  pinned: false,
  repeat: "none",
  style: "classic",
  createdAt: 1,
  ...overrides,
});

test("新建待办清理标题并夹紧预估番茄数", () => {
  const created = createTodo({ title: "  写周报  ", estimate: 99, priority: 2 });
  assert.equal(created.title, "写周报");
  assert.equal(created.estimate, 12);
  assert.equal(created.completed, 0);
  assert.equal(created.focusMinutes, 0);
  assert.equal(createTodo({ title: "x", estimate: 0, priority: 0 }).estimate, 1);
});

test("步骤纯函数生成带标题的未完成项", () => {
  const step = createStep("t1", "  第一步 ");
  assert.equal(step.title, "第一步");
  assert.equal(step.done, false);
});

test("标签按名称忽略大小写复用，空名不创建", () => {
  const tags = [{ id: "tag-work", name: "工作", color: "#007aff" }];
  assert.equal(findOrCreateTag(tags, "工作")?.id, "tag-work");
  assert.equal(findOrCreateTag(tags, "  工作  ")?.id, "tag-work");
  assert.equal(findOrCreateTag(tags, "   "), null);

  const fresh = findOrCreateTag([], "阅读");
  assert.equal(fresh?.name, "阅读");
  assert.equal(fresh?.color, TAG_COLORS[0]);
});

test("删除标签同时从所有待办上摘除", () => {
  const tags = [
    { id: "a", name: "A", color: "#000" },
    { id: "b", name: "B", color: "#111" },
  ];
  const result = removeTagFromLists(tags, [todo({ tags: ["a", "b"] })], "a");
  assert.deepEqual(result.tags.map((t) => t.id), ["b"]);
  assert.deepEqual(result.todos[0].tags, ["b"]);
});

test("勾选全部步骤会联动完成待办，取消任一步骤会取消完成", () => {
  const base = todo({
    steps: [
      { id: "s1", title: "一", done: false },
      { id: "s2", title: "二", done: false },
    ],
  });
  const oneDone = toggleStepOnTodo([base], "t1", "s1", 100);
  assert.equal(oneDone[0].done, false);

  const allDone = toggleStepOnTodo(oneDone, "t1", "s2", 200);
  assert.equal(allDone[0].done, true);
  assert.equal(allDone[0].doneAt, 200);

  const reopened = toggleStepOnTodo(allDone, "t1", "s1", 300);
  assert.equal(reopened[0].done, false);
  assert.equal(reopened[0].doneAt, undefined);
});

test("删除步骤不影响其它任务", () => {
  const todos = [
    todo({ id: "t1", steps: [{ id: "s1", title: "一", done: false }] }),
    todo({ id: "t2", steps: [{ id: "s1", title: "二", done: false }] }),
  ];
  const next = removeStepFromTodos(todos, "t1", "s1");
  assert.deepEqual(next[0].steps, []);
  assert.equal(next[1].steps.length, 1);
});

test("步骤排序生效，越界或原地不动时返回原引用", () => {
  const base = todo({
    steps: [
      { id: "s1", title: "一", done: false },
      { id: "s2", title: "二", done: false },
      { id: "s3", title: "三", done: false },
    ],
  });
  const moved = reorderSteps([base], "t1", 0, 2);
  assert.deepEqual(moved[0].steps.map((s) => s.id), ["s2", "s3", "s1"]);

  assert.equal(reorderSteps([base], "t1", 1, 1)[0], base);
  assert.equal(reorderSteps([base], "t1", -1, 1)[0], base);
  assert.equal(reorderSteps([base], "t1", 0, 9)[0], base);
});

test("完成待办会同步勾选步骤，取消完成会同步取消", () => {
  const base = todo({
    steps: [
      { id: "s1", title: "一", done: false },
      { id: "s2", title: "二", done: false },
    ],
  });
  const done = toggleDone([base], "t1", 50);
  assert.equal(done[0].done, true);
  assert.equal(done[0].doneAt, 50);
  assert.ok(done[0].steps.every((s) => s.done));

  const undone = toggleDone(done, "t1", 60);
  assert.equal(undone[0].done, false);
  assert.equal(undone[0].doneAt, undefined);
  assert.ok(undone[0].steps.every((s) => !s.done));
});

test("删除、清理与局部更新待办列表", () => {
  const todos = [todo({ id: "a" }), todo({ id: "b", done: true }), todo({ id: "c" })];
  assert.deepEqual(removeTodoFromList(todos, "b").map((t) => t.id), ["a", "c"]);
  assert.deepEqual(clearCompletedTodos(todos).map((t) => t.id), ["a", "c"]);

  const updated = updateTodoInList(todos, "a", { title: "改名", priority: 2 });
  assert.equal(updated[0].title, "改名");
  assert.equal(updated[0].priority, 2);
  assert.equal(updated[1].title, "任务");
});

test("新建倒数日校验标题与日期", () => {
  const valid = createCountdown({
    title: "  生日 ",
    date: "2030-05-01",
    color: "#f00",
    repeat: "yearly",
    style: "classic",
  });
  assert.equal(valid?.title, "生日");
  assert.equal(valid?.pinned, false);
  assert.equal(createCountdown({ title: " ", date: "2030-05-01", color: "#f00", repeat: "none", style: "classic" }), null);
  assert.equal(createCountdown({ title: "生日", date: "", color: "#f00", repeat: "none", style: "classic" }), null);
});

test("农历倒数日保留闰月标记，公历不带", () => {
  const lunar = createCountdown({
    title: "春节",
    date: "2030-01-01",
    color: "#f00",
    repeat: "yearly",
    style: "classic",
    calendar: "lunar",
    leapMonth: true,
  });
  assert.equal(lunar?.calendar, "lunar");
  assert.equal(lunar?.leapMonth, true);

  const solar = createCountdown({
    title: "元旦",
    date: "2030-01-01",
    color: "#f00",
    repeat: "none",
    style: "classic",
    calendar: "solar",
    leapMonth: true,
  });
  assert.equal(solar?.leapMonth, undefined);
});

test("编辑倒数日备注会去除首尾空白，空白备注会清除", () => {
  const list = [countdown({ note: "旧备注" })];
  const updated = updateCountdownInList(list, "c1", { note: "  新备注  " });
  assert.equal(updated[0].note, "新备注");

  const cleared = updateCountdownInList(updated, "c1", { note: "   " });
  assert.equal(cleared[0].note, undefined);

  const renamed = updateCountdownInList(updated, "c1", { title: "改名" });
  assert.equal(renamed[0].note, "新备注");
});

test("倒数日更新、删除与置顶", () => {
  const list = [countdown({ id: "a" }), countdown({ id: "b" })];
  const updated = updateCountdownInList(list, "a", { title: "新标题" });
  assert.equal(updated[0].title, "新标题");
  assert.deepEqual(removeCountdownFromList(list, "a").map((c) => c.id), ["b"]);

  const pinned = toggleCountdownPinned(list, "b");
  assert.equal(pinned[1].pinned, true);
  assert.equal(pinned[0].pinned, false);
});

test("倒数日排序只写入传入 id 的顺序", () => {
  const list = [countdown({ id: "a" }), countdown({ id: "b" }), countdown({ id: "c" })];
  const reordered = reorderCountdowns(list, ["b", "a"]);
  assert.equal(reordered.find((c) => c.id === "b")?.order, 0);
  assert.equal(reordered.find((c) => c.id === "a")?.order, 1);
  assert.equal(reordered.find((c) => c.id === "c")?.order, undefined);
});
