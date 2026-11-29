"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PRIORITY_LABEL, TASK_PRIORITIES } from "@/lib/constants";
import type { MemberDTO } from "@/lib/types";

const ALL = "__all__";
const UNASSIGNED = "unassigned";

/**
 * Filters live in the URL (`?q=&priority=&assignee=`): the server page reads
 * them and queries with them, so they survive hard refreshes and can be shared.
 */
export function BoardFilters({ members }: { members: MemberDTO[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  const urlQ = searchParams.get("q") ?? "";
  const priority = searchParams.get("priority") ?? ALL;
  const assignee = searchParams.get("assignee") ?? ALL;

  const [q, setQ] = useState(urlQ);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Last `q` this component wrote to the URL. Lets the sync effect ignore our own
  // writes, otherwise a slow round-trip would overwrite characters typed meanwhile.
  const pushedQ = useRef(urlQ);

  // Keep the box in sync only when the URL changed from outside (back/forward).
  useEffect(() => {
    if (urlQ !== pushedQ.current) {
      pushedQ.current = urlQ;
      setQ(urlQ);
    }
  }, [urlQ]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  function update(key: "q" | "priority" | "assignee", value: string | null) {
    if (key === "q") pushedQ.current = value ?? "";
    const next = new URLSearchParams(searchParams.toString());
    if (value && value !== ALL) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  function onSearch(value: string) {
    setQ(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => update("q", value.trim() || null), 300);
  }

  const active = Boolean(urlQ) || priority !== ALL || assignee !== ALL;

  return (
    <div role="search" aria-label="Filter tasks" className="flex flex-wrap items-center gap-2" aria-busy={pending}>
      <div className="relative w-full sm:w-64">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          value={q}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search tasks…"
          aria-label="Search tasks"
          className="pl-8"
          maxLength={100}
        />
      </div>

      <Select value={priority} onValueChange={(v) => update("priority", v)}>
        <SelectTrigger aria-label="Filter by priority" className="w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All priorities</SelectItem>
          {TASK_PRIORITIES.map((p) => (
            <SelectItem key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={assignee} onValueChange={(v) => update("assignee", v)}>
        <SelectTrigger aria-label="Filter by assignee" className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Everyone</SelectItem>
          <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
          {members.map((m) => (
            <SelectItem key={m.userId} value={m.userId}>
              {m.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {active ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            if (timer.current) clearTimeout(timer.current);
            pushedQ.current = "";
            setQ("");
            startTransition(() => router.replace(pathname, { scroll: false }));
          }}
        >
          <XIcon aria-hidden="true" /> Clear filters
        </Button>
      ) : null}
    </div>
  );
}
