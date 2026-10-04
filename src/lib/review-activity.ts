import { toISODate } from "@/lib/date";
import {
  loadBooks,
  loadGoals,
  loadHabitLogs,
  loadHabits,
  loadMilestones,
  loadRestPlans,
  loadWeekPlans,
} from "@/lib/life-path-storage";
import { getQuotes, getTimeEntries, getTodos } from "@/lib/storage";

/**
 * 复盘用的「这段时间实际做了什么」：日记之外的记录——习惯打卡、完成的任务和待办、
 * 周末计划完成情况、新摘的金句、读书进度、里程碑、时长记录的备注、目标进度。
 * 很多事情做了但没写进日记，只看日记会把充实的一周复盘成「无记录」。
 * 这些都是标题 / 数字，不含日记正文，不受日记授权限制。
 */

export interface ReviewActivity {
  habits: Array<{ name: string; target: string; daysDone: number; daysPlanned: number; total: string; dates: string[] }>;
  tasksDone: Array<{ text: string; goal?: string; date: string }>;
  tasksOpen: Array<{ text: string; goal?: string }>;
  todosDone: Array<{ text: string; date: string }>;
  restPlans: Array<{ name: string; dates: string; done: number; total: number; doneItems: string[] }>;
  quotes: Array<{ text: string; book?: string; date: string }>;
  books: Array<{ title: string; status: string; progress: number; finishedAt?: string }>;
  milestones: Array<{ date: string; title: string }>;
  timeNotes: Array<{ date: string; type: string; hours: number; note: string }>;
  goals: Array<{ title: string; progress: number; deadline?: string }>;
}

const trim = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

export function buildReviewActivity(range: { start: Date; end: Date }): ReviewActivity {
  const start = toISODate(range.start);
  const end = toISODate(range.end);
  const inRange = (date?: string | null) => !!date && date.slice(0, 10) >= start && date.slice(0, 10) <= end;
  const days = Math.round((range.end.getTime() - range.start.getTime()) / 86400000) + 1;

  const goals = loadGoals();
  const goalTitle = new Map(goals.map((g) => [g.id, g.title]));

  // 习惯：区间内打卡的天数与总量
  const logs = loadHabitLogs().filter((l) => inRange(l.date) && !l.rest && l.amount > 0);
  const habits = loadHabits()
    .filter((h) => !h.archivedAt || inRange(h.archivedAt))
    .map((h) => {
      const mine = logs.filter((l) => l.habitId === h.id).sort((a, b) => a.date.localeCompare(b.date));
      const total = mine.reduce((sum, l) => sum + l.amount, 0);
      return {
        name: h.name,
        target: `每天 ${h.dailyTarget} ${h.unit}，每周 ${h.weeklyDays} 天`,
        daysDone: mine.filter((l) => l.amount >= h.dailyTarget).length,
        daysPlanned: Math.round((h.weeklyDays * days) / 7),
        total: `${Math.round(total * 10) / 10} ${h.unit}`,
        dates: mine.map((l) => l.date.slice(5)),
      };
    })
    .filter((h) => h.dates.length > 0 || h.daysPlanned > 0);

  // 本周任务：区间内完成的，以及区间涉及的周里还没完成的
  const tasksDone: ReviewActivity["tasksDone"] = [];
  const tasksOpen: ReviewActivity["tasksOpen"] = [];
  for (const plan of Object.values(loadWeekPlans())) {
    for (const t of plan.tasks) {
      const goal = goalTitle.get(t.goalId);
      if (t.done && inRange(t.completedAt)) tasksDone.push({ text: trim(t.text, 60), ...(goal ? { goal } : {}), date: t.completedAt!.slice(5, 10) });
      else if (!t.done && inRange(plan.createdAt)) tasksOpen.push({ text: trim(t.text, 60), ...(goal ? { goal } : {}) });
    }
  }

  const todosDone = getTodos()
    .filter((t) => t.done && inRange(t.completedAt))
    .map((t) => ({ text: trim(t.text, 60), date: t.completedAt!.slice(5, 10) }));

  // 周末 / 假期计划：区间内各天的完成情况（只看任务类，吃饭休息不计）
  const restPlans = loadRestPlans()
    .map((p) => {
      const items = p.days.filter((d) => inRange(d.date)).flatMap((d) => d.items.map((i) => ({ ...i, date: d.date })));
      const work = items.filter((i) => !["rest", "life"].includes(i.kind));
      return {
        name: p.name,
        dates: `${p.start.slice(5)}–${p.end.slice(5)}`,
        done: work.filter((i) => i.done).length,
        total: work.length,
        doneItems: work.filter((i) => i.done).map((i) => `${i.date.slice(5)} ${trim(i.title, 30)}`).slice(0, 20),
      };
    })
    .filter((p) => p.total > 0);

  const quotes = getQuotes()
    .filter((q) => inRange(q.createdAt))
    .slice(0, 15)
    .map((q) => ({ text: trim(q.text, 80), ...(q.book ? { book: q.book } : {}), date: q.createdAt.slice(5, 10) }));

  const books = loadBooks()
    .filter((b) => inRange(b.updatedAt) || inRange(b.finishedAt) || b.status === "reading")
    .map((b) => ({
      title: b.title,
      status: b.status === "done" ? "读完" : b.status === "reading" ? "在读" : "想读",
      progress: b.progress,
      ...(b.finishedAt ? { finishedAt: b.finishedAt } : {}),
    }))
    .filter((b) => b.status !== "想读");

  const milestones = loadMilestones()
    .filter((m) => inRange(m.date))
    .map((m) => ({ date: m.date, title: m.title }));

  const timeNotes = getTimeEntries()
    .filter((e) => inRange(e.date) && e.note?.trim())
    .slice(0, 30)
    .map((e) => ({ date: e.date.slice(5), type: e.type === "study" ? "学习" : "阅读", hours: e.hours, note: trim(e.note!.trim(), 40) }));

  return {
    habits,
    tasksDone: tasksDone.slice(0, 30),
    tasksOpen: tasksOpen.slice(0, 15),
    todosDone: todosDone.slice(0, 30),
    restPlans,
    quotes,
    books,
    milestones,
    timeNotes,
    goals: goals
      .filter((g) => g.targetValue > 0)
      .map((g) => ({ title: g.title, progress: Math.round((g.currentValue / g.targetValue) * 100), ...(g.deadline ? { deadline: g.deadline } : {}) })),
  };
}
