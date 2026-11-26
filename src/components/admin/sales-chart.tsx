"use client";

import { useState } from "react";
import { Area, AreaChart, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/lib/format";

type Point = { date: string; revenue: number; orders: number };

const short = (d: string) => {
  const [, m, day] = d.split("-");
  return `${day}/${m}`;
};

export function SalesChart({ series }: { series: Point[] }) {
  const [range, setRange] = useState<30 | 90>(30);
  const [mode, setMode] = useState<"revenue" | "orders">("revenue");
  const data = series.slice(-range);
  const totalRev = data.reduce((s, p) => s + p.revenue, 0);
  const totalOrders = data.reduce((s, p) => s + p.orders, 0);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-text-muted">
          <span className="font-heading text-base font-semibold text-foreground">{formatINR(totalRev)}</span> demo revenue ·{" "}
          <span className="font-heading text-base font-semibold text-foreground">{totalOrders}</span> orders in the last {range} days
        </p>
        <div className="flex gap-1.5">
          <div className="flex gap-1" role="group" aria-label="Metric">
            {(["revenue", "orders"] as const).map((m) => (
              <Button key={m} size="xs" variant={mode === m ? "default" : "outline"} onClick={() => setMode(m)} aria-pressed={mode === m}>
                {m === "revenue" ? "Revenue" : "Orders"}
              </Button>
            ))}
          </div>
          <div className="flex gap-1" role="group" aria-label="Range">
            {([30, 90] as const).map((r) => (
              <Button key={r} size="xs" variant={range === r ? "default" : "outline"} onClick={() => setRange(r)} aria-pressed={range === r}>
                {r}d
              </Button>
            ))}
          </div>
        </div>
      </div>
      <div className="h-64 w-full" role="img" aria-label={`${mode} per day for the last ${range} days`}>
        <ResponsiveContainer width="100%" height="100%">
          {mode === "revenue" ? (
            <AreaChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="var(--brand)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" tickFormatter={short} stroke="var(--text-muted)" fontSize={11} tickLine={false} axisLine={false} minTickGap={24} />
              <YAxis stroke="var(--text-muted)" fontSize={11} tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
              <Tooltip
                contentStyle={{ background: "var(--popover)", border: "1px solid var(--line)", borderRadius: 8, color: "var(--foreground)", boxShadow: "var(--admin-shadow)", fontSize: 12 }}
                labelFormatter={(l) => String(l)}
                formatter={(v) => [formatINR(Number(v)), "Revenue"]}
              />
              <Area type="monotone" dataKey="revenue" stroke="var(--brand)" strokeWidth={2} fill="url(#rev)" />
            </AreaChart>
          ) : (
            <ComposedChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" tickFormatter={short} stroke="var(--text-muted)" fontSize={11} tickLine={false} axisLine={false} minTickGap={24} />
              <YAxis allowDecimals={false} stroke="var(--text-muted)" fontSize={11} tickLine={false} axisLine={false} width={32} />
              <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--line)", borderRadius: 8, color: "var(--foreground)", boxShadow: "var(--admin-shadow)", fontSize: 12 }} formatter={(v) => [String(v), "Orders"]} />
              <Bar dataKey="orders" fill="var(--brand)" radius={[2, 2, 0, 0]} />
              <Line dataKey="orders" stroke="transparent" dot={false} activeDot={false} />
            </ComposedChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
