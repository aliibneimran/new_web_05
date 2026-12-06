"use client";

import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatBDT } from "@/lib/format";
import type { DailyPoint } from "@/lib/admin/queries";

/** Daily revenue (area) + order count (bars) for the last 14 days. */
export function RevenueChart({ data }: { data: DailyPoint[] }) {
  return (
    <div className="h-[260px] w-full sm:h-[300px]" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(36 22% 88%)" />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "hsl(30 8% 42%)" }}
            interval="preserveStartEnd"
            minTickGap={18}
          />
          <YAxis
            yAxisId="revenue"
            tickLine={false}
            axisLine={false}
            width={58}
            tick={{ fontSize: 11, fill: "hsl(30 8% 42%)" }}
            tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
          />
          <YAxis yAxisId="orders" orientation="right" tickLine={false} axisLine={false} width={30}
            tick={{ fontSize: 11, fill: "hsl(30 8% 42%)" }} allowDecimals={false} />
          <Tooltip
            cursor={{ fill: "hsl(38 40% 94% / 0.6)" }}
            contentStyle={{
              borderRadius: 12,
              border: "1px solid hsl(36 22% 88%)",
              boxShadow: "0 10px 32px -8px hsl(35 25% 40% / 0.18)",
              fontSize: 12,
            }}
            formatter={(value, name) => {
              if (name === "revenue") return [formatBDT(Number(value)), "রেভিনিউ"];
              return [value, "অর্ডার"];
            }}
          />
          <Bar
            yAxisId="orders"
            dataKey="orders"
            fill="hsl(144 30% 55% / 0.35)"
            radius={[3, 3, 0, 0]}
            barSize={10}
          />
          <Area
            yAxisId="revenue"
            type="monotone"
            dataKey="revenue"
            stroke="hsl(144 39% 26%)"
            strokeWidth={2.5}
            fill="url(#revenueGradient)"
            activeDot={{ r: 4, fill: "hsl(144 39% 26%)" }}
          />
          <defs>
            <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(144 39% 26%)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="hsl(144 39% 26%)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
