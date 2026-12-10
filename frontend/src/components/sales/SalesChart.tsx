import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

interface SalesChartProps {
  data: Array<{ day: string; sales: number }>
}

function SalesTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number }>; label?: string }) {
  if (!active || !payload?.length) return null
  return <div className="chart-tooltip"><strong>{label}</strong><div><i className="sales-tooltip-dot" />Sales<b>GH₵ {payload[0].value.toLocaleString('en-GH')}</b></div></div>
}

export function SalesChart({ data }: SalesChartProps) {
  return <div className="revenue-chart sales-chart" role="img" aria-label="Sales revenue over the last seven days">
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 10, right: 2, left: -18, bottom: 0 }}>
        <defs><linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#3B82F6" stopOpacity={0.19} /><stop offset="100%" stopColor="#3B82F6" stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid stroke="#263449" strokeDasharray="3 5" vertical={false} />
        <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#75849b', fontSize: 11 }} tickMargin={12} />
        <YAxis axisLine={false} tickLine={false} tick={{ fill: '#75849b', fontSize: 11 }} tickFormatter={(value: number) => value === 0 ? '0' : `${value / 1000}k`} tickCount={5} />
        <Tooltip content={<SalesTooltip />} cursor={{ stroke: '#40516a', strokeDasharray: '4 4' }} />
        <Area type="monotone" dataKey="sales" name="Sales" stroke="#60A5FA" strokeWidth={2.2} fill="url(#salesFill)" activeDot={{ r: 4, fill: '#60A5FA', stroke: '#172235', strokeWidth: 3 }} />
      </AreaChart>
    </ResponsiveContainer>
  </div>
}
