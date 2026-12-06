"use client";

import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import type { SourcePoint } from "@/lib/admin/queries";

const SOURCE_COLORS: Record<string, string> = {
  WEBSITE: "hsl(144 39% 26%)",
  POS: "hsl(35 72% 47%)",
  CALL: "hsl(16 56% 49%)",
  MESSENGER: "hsl(38 45% 58%)",
  WHATSAPP: "hsl(28 45% 40%)",
};

/** Orders by source (last 30 days) — donut chart with BN legend. */
export function OrderSourceChart({ data }: { data: SourcePoint[] }) {
  const total = data.reduce((sum, d) => sum + d.count, 0);

  if (total === 0) {
    return (
      <div className="flex h-[260px] items-center justify-center text-sm text-muted-foreground sm:h-[300px]">
        গত ৩০ দিনে কোনো অর্ডার নেই
      </div>
    );
  }

  const chartData = data.filter((d) => d.count > 0);

  return (
    <div className="h-[260px] w-full sm:h-[300px]" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={chartData}
            dataKey="count"
            nameKey="label"
            innerRadius="52%"
            outerRadius="78%"
            paddingAngle={3}
            strokeWidth={2}
          >
            {chartData.map((entry) => (
              <Cell key={entry.source} fill={SOURCE_COLORS[entry.source] ?? "hsl(144 30% 55%)"} />
            ))}
          </Pie>
          <Tooltip
            formatter={(value, name) => [`${value} অর্ডার`, String(name)]}
            contentStyle={{
              borderRadius: 12,
              border: "1px solid hsl(36 22% 88%)",
              boxShadow: "0 10px 32px -8px hsl(35 25% 40% / 0.18)",
              fontSize: 12,
            }}
          />
          <Legend
            verticalAlign="bottom"
            iconType="circle"
            iconSize={9}
            formatter={(value) => (
              <span style={{ fontSize: 12, color: "hsl(30 15% 22%)" }}>{String(value)}</span>
            )}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
