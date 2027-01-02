"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { FormEvent, useRef, useState } from "react";

import { getTodayISODate } from "@/lib/date";
import { addTodo, toggleTodo } from "@/lib/storage";
import { useTodosStore } from "@/lib/storage-store";
import type { TodoItem } from "@/types";

const MAX_VISIBLE = 4;

function dueBadge(due: string): { label: string; color: string } | null {
  const today = getTodayISODate();
  const diff = Math.round(
    (new Date(`${due}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86400000,
  );
  if (diff < 0) return { label: `逾期${-diff}天`, color: "var(--m-danger)" };
  if (diff === 0) return { label: "今天", color: "var(--m-accent)" };
  if (diff === 1) return { label: "明天", color: "var(--m-ink2)" };
  const [, mm, dd] = due.split("-");
  return { label: `${Number(mm)}/${Number(dd)}`, color: "var(--m-ink3)" };
}

export function HomeTodoCard({ showQuickAdd = false }: { showQuickAdd?: boolean }) {
  const todos = useTodosStore();
  const [text, setText] = useState("");
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const today = getTodayISODate();
  const quadrantPriority = { q1: 1, q3: 2, q2: 3, q4: 4 };
  const priority = (todo: TodoItem) => todo.dueDate && todo.dueDate <= today ? 0 : quadrantPriority[todo.quadrant];
  const active = todos.filter((t) => !t.done).sort((a, b) =>
    priority(a) - priority(b) ||
    (a.dueDate ?? "9999-12-31").localeCompare(b.dueDate ?? "9999-12-31") ||
    a.order - b.order);
  const visible = active.slice(0, MAX_VISIBLE);
  const overflow = active.length - visible.length;

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!text.trim()) return;
    addTodo(text);
    setText("");
  };

  return (
    <div className="glass-todo-card">
      <Link href="/life-path?view=todo" aria-label="打开待办清单" className="glass-todo-heading">
        <span>待办事项</span>
        <ChevronRight size={17} aria-hidden="true" />
      </Link>

      {/* Quick add */}
      {(showQuickAdd || quickAddOpen || active.length > 0) && <form onSubmit={onSubmit} className="mb-3 flex items-center gap-2">
        <input
          ref={input}
          aria-label="新增待办"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="添加一项…"
          maxLength={200}
          className="h-9 min-w-0 flex-1 rounded-xl px-3 text-sm outline-none"
          style={{
            background: "var(--m-base)",
            border: "1px solid var(--m-rule)",
            color: "var(--m-ink)",
            fontFamily: "var(--v5-serif)",
          }}
        />
        <button
          type="submit"
          disabled={!text.trim()}
          aria-label="添加待办"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-opacity disabled:opacity-40"
          style={{ background: "var(--v5-accent-fill)", color: "var(--v5-accent-fill-ink)" }}
        >
          <Plus size={16} />
        </button>
      </form>}

      {/* List */}
      {active.length === 0 && !quickAddOpen && !showQuickAdd ? (
        <button
          type="button"
          className="glass-todo-empty"
          onClick={() => {
            setQuickAddOpen(true);
            requestAnimationFrame(() => input.current?.focus());
          }}
        >
          暂无待办，点此添加
        </button>
      ) : active.length > 0 && (
        <div className="space-y-1.5">
          <AnimatePresence initial={false}>
            {visible.map((t) => (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, height: 0, transition: { duration: 0.18 } }}
                transition={{ duration: 0.2 }}
                className="flex items-center gap-2.5"
              >
                <button
                  type="button"
                  aria-label="标记为完成"
                  onClick={() => toggleTodo(t.id)}
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-all"
                  style={{ border: "1.5px solid var(--m-ink3)", background: "transparent" }}
                >
                  <Check size={11} color="transparent" />
                </button>
                <span className="truncate text-sm leading-6" style={{ color: "var(--m-ink2)", fontFamily: "var(--v5-serif)" }}>
                  {t.text}
                </span>
                {t.dueDate && (() => {
                  const b = dueBadge(t.dueDate);
                  return b ? (
                    <span className="ml-auto shrink-0 text-[11px]" style={{ color: b.color }}>
                      {b.label}
                    </span>
                  ) : null;
                })()}
              </motion.div>
            ))}
          </AnimatePresence>
          {overflow > 0 && (
            <Link
              href="/life-path?view=todo"
              className="block pt-1 text-xs"
              style={{ color: "var(--m-ink3)" }}
            >
              还有 {overflow} 项…
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
