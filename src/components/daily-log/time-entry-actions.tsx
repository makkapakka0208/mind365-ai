"use client";

import { FormEvent, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getTodayISODate } from "@/lib/date";
import { saveTimeEntry } from "@/lib/storage";
import type { TimeEntry } from "@/types";

function TimeEntryDialog({
  type,
  onClose,
}: {
  type: TimeEntry["type"];
  onClose: () => void;
}) {
  const [hours, setHours] = useState("");
  const [note, setNote] = useState("");
  const title = type === "study" ? "给今天记一点学习时间" : "记录一次阅读片刻";

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = Number(hours);
    if (!Number.isFinite(value) || value <= 0) return;
    void saveTimeEntry({
      date: getTodayISODate(),
      type,
      hours: value,
      note,
    });
    onClose();
  };

  return (
    <Dialog onClose={onClose} open title={title}>
      <form className="grid gap-4" onSubmit={onSubmit}>
        <label className="grid gap-2 text-sm font-medium" style={{ color: "var(--m-ink)" }}>
          时长
          <Input
            autoFocus
            min={0}
            onChange={(event) => setHours(event.target.value)}
            placeholder="0.5"
            step={0.5}
            type="number"
            value={hours}
          />
        </label>
        <label className="grid gap-2 text-sm font-medium" style={{ color: "var(--m-ink)" }}>
          一句话备注
          <Input
            onChange={(event) => setNote(event.target.value)}
            placeholder={type === "study" ? "今天学了什么？" : "今天读到了什么？"}
            type="text"
            value={note}
          />
        </label>
        <div className="flex items-center justify-end gap-3">
          <Button onClick={onClose} type="button" variant="ghost">
            取消
          </Button>
          <Button disabled={!Number.isFinite(Number(hours)) || Number(hours) <= 0} type="submit" variant="primary">
            写下来
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function TimeEntryActions() {
  const [type, setType] = useState<TimeEntry["type"] | null>(null);

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <Button onClick={() => setType("study")} size="sm" type="button" variant="ghost">记录学习时间</Button>
      <Button onClick={() => setType("reading")} size="sm" type="button" variant="ghost">记录阅读时间</Button>
      {type && <TimeEntryDialog onClose={() => setType(null)} type={type} />}
    </div>
  );
}
