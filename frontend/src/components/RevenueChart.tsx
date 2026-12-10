import { CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart } from 'recharts'
import { revenueByMonth } from '../data/dashboard'

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string }) {
  if (!active || !payload?.length) return null
  return <div className="chart-tooltip"><strong>{label}</strong>{payload.map((item) => <div key={item.name}><i style={{ background: item.color }} />{item.name}<b>GH₵ {item.value.toLocaleString()}</b></div>)}</div>
}

export function RevenueChart() {
  return <div className="revenue-chart" role="img" aria-label="Revenue and expenses chart for May">
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={revenueByMonth} margin={{ top: 10, right: 2, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#3B82F6" stopOpacity={0.19} /><stop offset="100%" stopColor="#3B82F6" stopOpacity={0} /></linearGradient>
          <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8B9BB5" stopOpacity={0.1} /><stop offset="100%" stopColor="#8B9BB5" stopOpacity={0} /></linearGradient>
        </defs>
        <CartesianGrid stroke="#263449" strokeDasharray="3 5" vertical={false} />
        <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#75849b', fontSize: 11 }} tickMargin={12} />
        <YAxis axisLine={false} tickLine={false} tick={{ fill: '#75849b', fontSize: 11 }} tickFormatter={(value: number) => value === 0 ? '0' : `${value / 1000}k`} tickCount={5} />
        <Tooltip content={<ChartTooltip />} cursor={{ stroke: '#40516a', strokeDasharray: '4 4' }} />
        <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#60A5FA" strokeWidth={2.2} fill="url(#revenueFill)" activeDot={{ r: 4, fill: '#60A5FA', stroke: '#172235', strokeWidth: 3 }} />
        <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#75849b" strokeWidth={1.8} fill="url(#expenseFill)" activeDot={{ r: 3, fill: '#94A3B8', stroke: '#172235', strokeWidth: 2 }} />
      </AreaChart>
    </ResponsiveContainer>
  </div>
}
