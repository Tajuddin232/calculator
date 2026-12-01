import { useState, useEffect, useRef, useCallback } from 'react';
import { House, PlusCircle, CalendarDays, CalendarRange, BarChart3, Trash2, Download, History, Loader2, ChevronLeft, ChevronRight, CheckCircle2 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts';

const api = async (url, opts) => {
  let r;
  try { r = await fetch('/api' + url, opts); } catch { throw new Error('No internet or server. Check connection and try again.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong. Try again.');
  return j;
};
const inr = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n || 0);
const IST = { timeZone: 'Asia/Kolkata' };
const istNow = () => new Date(Date.now() + 19800000).toISOString();
const dDate = (d) => new Date(d).toLocaleDateString('en-IN', { ...IST, day: '2-digit', month: 'short', year: 'numeric' });
const dTime = (d) => new Date(d).toLocaleTimeString('en-IN', { ...IST, hour: '2-digit', minute: '2-digit' });
const dayLabel = (s) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'long' });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const tone = (p) => (p > 0 ? 'text-green-700' : p < 0 ? 'text-red-600' : 'text-slate-700');
const signed = (p) => (p < 0 ? '-' : '') + inr(Math.abs(p));

function useFetch(url) {
  const [s, set] = useState({ data: null, err: null, loading: true });
  const load = useCallback(() => {
    set((p) => ({ ...p, loading: true, err: null }));
    api(url).then((data) => set({ data, err: null, loading: false })).catch((e) => set({ data: null, err: e.message, loading: false }));
  }, [url]);
  useEffect(load, [load]);
  return { ...s, reload: load };
}

function Async({ f, children }) {
  if (f.loading && !f.data) return <div className="flex justify-center py-16 text-green-700"><Loader2 className="animate-spin" size={36} /></div>;
  if (f.err) return (
    <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-red-700">
      <p className="font-medium">{f.err}</p>
      <button onClick={f.reload} className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-white font-semibold">Try again</button>
    </div>
  );
  return children(f.data);
}

const Title = ({ children }) => <h1 className="text-xl font-bold mb-3">{children}</h1>;

function Cards({ label, t, big }) {
  return (
    <section className="mb-5">
      <h2 className="font-semibold text-slate-500 mb-2">{label}{t.pairs !== undefined && <span className="font-normal"> · {t.pairs} {t.pairs === 1 ? 'pair' : 'pairs'}</span>}</h2>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <p className="text-sm text-slate-500">Sales</p>
          <p className={`font-extrabold mt-1 ${big ? 'text-3xl' : 'text-2xl'}`}>{inr(t.sales)}</p>
        </div>
        <div className={`rounded-2xl border p-4 ${t.profit < 0 ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'}`}>
          <p className="text-sm text-slate-500">{t.profit < 0 ? 'Loss' : 'Profit'}</p>
          <p className={`font-extrabold mt-1 ${big ? 'text-3xl' : 'text-2xl'} ${tone(t.profit)}`}>{signed(t.profit)}</p>
        </div>
      </div>
    </section>
  );
}

function Totals({ t }) {
  const rows = [['Total sales', inr(t.sales), ''], ['Purchase cost', inr(t.cost), ''], [t.profit < 0 ? 'Total loss' : 'Total profit', signed(t.profit), tone(t.profit)], ['Pairs sold', t.pairs, '']];
  return (
    <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100 mb-4">
      {rows.map(([k, v, c]) => <div key={k} className="flex justify-between px-4 py-3"><span className="text-slate-600">{k}</span><span className={`font-bold text-lg ${c}`}>{v}</span></div>)}
    </div>
  );
}

function HomeScreen({ go }) {
  const d = useFetch('/reports/daily'), m = useFetch('/reports/monthly'), y = useFetch('/reports/yearly');
  const f = { loading: d.loading || m.loading || y.loading, err: d.err || m.err || y.err, data: d.data && m.data && y.data, reload: () => { d.reload(); m.reload(); y.reload(); } };
  return (
    <>
      <Title>ShoeCalc</Title>
      <Async f={f}>{() => (
        <>
          <Cards label="Today" t={d.data.totals} big />
          <Cards label="This month" t={m.data.totals} />
          <Cards label="This year" t={y.data.totals} />
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => go('history')} className="flex items-center justify-center gap-2 rounded-2xl bg-white border border-slate-200 py-4 font-semibold"><History size={20} /> All sales</button>
            <a href="/api/export" className="flex items-center justify-center gap-2 rounded-2xl bg-white border border-slate-200 py-4 font-semibold"><Download size={20} /> Backup</a>
          </div>
        </>
      )}</Async>
    </>
  );
}

function AddSale() {
  const [p, setP] = useState(''), [s, setS] = useState('');
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(null);
  const lock = useRef(false), first = useRef(null);
  const ok = p !== '' && s !== '' && Number(p) >= 0 && Number(s) >= 0;
  const live = ok ? Number(s) - Number(p) : null;

  const submit = async () => {
    if (lock.current || !ok) return;
    lock.current = true; setBusy(true); setMsg(null);
    try {
      const r = await api('/sales', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ purchasePrice: p, sellingPrice: s }) });
      setMsg({ good: true, text: r.profit < 0 ? `Sale added. Loss ${inr(-r.profit)}` : `Sale added. Profit ${inr(r.profit)}`, loss: r.profit < 0 });
      setP(''); setS(''); first.current?.focus();
    } catch (e) { setMsg({ good: false, text: e.message }); }
    finally { lock.current = false; setBusy(false); }
  };

  const input = 'w-full rounded-2xl border-2 border-slate-200 bg-white px-4 py-4 text-3xl font-bold focus:border-green-600 focus:outline-none';
  return (
    <>
      <Title>Add sale</Title>
      <label className="block mb-4"><span className="text-slate-600 font-medium">Purchase price (₹)</span>
        <input ref={first} className={input} inputMode="decimal" type="number" min="0" step="any" placeholder="0" value={p} onChange={(e) => setP(e.target.value)} /></label>
      <label className="block mb-4"><span className="text-slate-600 font-medium">Selling price (₹)</span>
        <input className={input} inputMode="decimal" type="number" min="0" step="any" placeholder="0" value={s} onChange={(e) => setS(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} /></label>
      <div className="h-14 flex items-center justify-center mb-2">
        {live !== null && <p className={`text-2xl font-extrabold ${tone(live)}`}>{live < 0 ? 'Loss' : 'Profit'}: {signed(live)}</p>}
      </div>
      <button onClick={submit} disabled={!ok || busy} className="w-full rounded-2xl bg-green-700 py-5 text-2xl font-extrabold text-white disabled:opacity-40 active:bg-green-800 flex items-center justify-center gap-2">
        {busy ? <Loader2 className="animate-spin" /> : null} Add sale
      </button>
      {msg && (
        <div className={`mt-4 rounded-2xl p-4 flex items-center gap-2 font-semibold ${msg.good ? (msg.loss ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-800') : 'bg-red-50 text-red-700'}`}>
          {msg.good && <CheckCircle2 />} {msg.text}
        </div>
      )}
    </>
  );
}

const Picker = ({ children, onPrev, onNext }) => (
  <div className="flex items-center gap-2 mb-4">
    <button onClick={onPrev} aria-label="Previous" className="rounded-xl bg-white border border-slate-200 p-3"><ChevronLeft /></button>
    <div className="flex-1">{children}</div>
    <button onClick={onNext} aria-label="Next" className="rounded-xl bg-white border border-slate-200 p-3"><ChevronRight /></button>
  </div>
);
const pickCls = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-center text-lg font-semibold';
const shiftDate = (s, n) => new Date(new Date(s + 'T00:00:00Z').getTime() + n * 86400000).toISOString().slice(0, 10);
const shiftMonth = (s, n) => { const [y, m] = s.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };

function Daily() {
  const [date, setDate] = useState(istNow().slice(0, 10));
  const f = useFetch('/reports/daily?date=' + date);
  return (
    <>
      <Title>Daily report</Title>
      <Picker onPrev={() => setDate(shiftDate(date, -1))} onNext={() => setDate(shiftDate(date, 1))}>
        <input type="date" className={pickCls} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </Picker>
      <Async f={f}>{(d) => (
        <>
          <Totals t={d.totals} />
          {d.sales.length === 0 ? <p className="text-center text-slate-500 py-6">No sales on this day.</p> : (
            <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
              <table className="w-full text-right">
                <thead><tr className="text-slate-500 text-sm border-b border-slate-100"><th className="text-left p-3">Sale</th><th className="p-3">Purchase</th><th className="p-3">Selling</th><th className="p-3">Profit</th></tr></thead>
                <tbody>{d.sales.map((x, i) => (
                  <tr key={x._id} className="border-b border-slate-50 last:border-0">
                    <td className="text-left p-3">Pair {i + 1}</td><td className="p-3">{inr(x.purchasePrice)}</td><td className="p-3">{inr(x.sellingPrice)}</td>
                    <td className={`p-3 font-bold ${tone(x.profit)}`}>{signed(x.profit)}</td>
                  </tr>))}</tbody>
              </table>
            </div>
          )}
        </>
      )}</Async>
    </>
  );
}

function Monthly() {
  const [month, setMonth] = useState(istNow().slice(0, 7));
  const f = useFetch('/reports/monthly?month=' + month);
  return (
    <>
      <Title>Monthly report</Title>
      <Picker onPrev={() => setMonth(shiftMonth(month, -1))} onNext={() => setMonth(shiftMonth(month, 1))}>
        <input type="month" className={pickCls} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
      </Picker>
      <Async f={f}>{(d) => (
        <>
          <Totals t={d.totals} />
          {d.days.length === 0 ? <p className="text-center text-slate-500 py-6">No sales this month.</p> : (
            <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
              <table className="w-full text-right">
                <thead><tr className="text-slate-500 text-sm border-b border-slate-100"><th className="text-left p-3">Date</th><th className="p-3">Sales</th><th className="p-3">Profit</th></tr></thead>
                <tbody>{d.days.map((x) => (
                  <tr key={x.date} className="border-b border-slate-50 last:border-0">
                    <td className="text-left p-3">{dayLabel(x.date)}</td><td className="p-3">{inr(x.sales)}</td>
                    <td className={`p-3 font-bold ${tone(x.profit)}`}>{signed(x.profit)}</td>
                  </tr>))}</tbody>
              </table>
            </div>
          )}
        </>
      )}</Async>
    </>
  );
}

function MonthChart({ title, data, dataKey, colorFn }) {
  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-3 mb-4">
      <p className="font-semibold mb-2 px-1">{title}</p>
      <div className="h-48">
        <ResponsiveContainer>
          <BarChart data={data}>
            <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} tickLine={false} />
            <YAxis tick={{ fontSize: 11 }} width={44} tickLine={false} axisLine={false} tickFormatter={(v) => (Math.abs(v) >= 1000 ? v / 1000 + 'k' : v)} />
            <Tooltip formatter={(v) => signed(v)} />
            <Bar dataKey={dataKey} radius={[4, 4, 0, 0]}>{data.map((r, i) => <Cell key={i} fill={colorFn(r[dataKey])} />)}</Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function Yearly() {
  const [year, setYear] = useState(Number(istNow().slice(0, 4)));
  const f = useFetch('/reports/yearly?year=' + year);
  return (
    <>
      <Title>Yearly report</Title>
      <Picker onPrev={() => setYear(year - 1)} onNext={() => setYear(year + 1)}><p className={pickCls}>{year}</p></Picker>
      <Async f={f}>{(d) => {
        const rows = d.months.map((m) => ({ ...m, name: MONTHS[m.month - 1] }));
        return (
          <>
            <Totals t={d.totals} />
            <MonthChart title="Sales each month" data={rows} dataKey="sales" colorFn={() => '#475569'} />
            <MonthChart title="Profit each month" data={rows} dataKey="profit" colorFn={(v) => (v < 0 ? '#dc2626' : '#15803d')} />
            <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
              <table className="w-full text-right">
                <thead><tr className="text-slate-500 text-sm border-b border-slate-100"><th className="text-left p-3">Month</th><th className="p-3">Sales</th><th className="p-3">Profit</th></tr></thead>
                <tbody>{rows.map((x) => (
                  <tr key={x.month} className="border-b border-slate-50 last:border-0">
                    <td className="text-left p-3">{x.name}</td><td className="p-3">{inr(x.sales)}</td><td className={`p-3 font-bold ${tone(x.profit)}`}>{signed(x.profit)}</td>
                  </tr>))}</tbody>
              </table>
            </div>
          </>
        );
      }}</Async>
    </>
  );
}

function HistoryScreen() {
  const f = useFetch('/sales');
  const [err, setErr] = useState(null);
  const del = async (x) => {
    if (!window.confirm(`Delete sale #${x.no}? (${inr(x.sellingPrice)} on ${dDate(x.soldAt)}). This cannot be undone.`)) return;
    try { await api('/sales/' + x._id, { method: 'DELETE' }); setErr(null); f.reload(); } catch (e) { setErr(e.message); }
  };
  return (
    <>
      <Title>All sales</Title>
      {err && <p className="mb-3 rounded-xl bg-red-50 p-3 text-red-700">{err}</p>}
      <Async f={f}>{(list) => list.length === 0 ? <p className="text-center text-slate-500 py-6">No sales yet.</p> : (
        <div className="space-y-2">{list.map((x) => (
          <div key={x._id} className="flex items-center gap-3 rounded-2xl bg-white border border-slate-200 p-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm text-slate-500">#{x.no} · {dDate(x.soldAt)} · {dTime(x.soldAt)}</p>
              <p className="text-slate-700">{inr(x.purchasePrice)} → {inr(x.sellingPrice)}</p>
            </div>
            <p className={`font-extrabold text-lg ${tone(x.profit)}`}>{signed(x.profit)}</p>
            <button onClick={() => del(x)} aria-label={`Delete sale ${x.no}`} className="p-2 text-slate-400 active:text-red-600"><Trash2 size={20} /></button>
          </div>))}
        </div>
      )}</Async>
    </>
  );
}

const TABS = [['home', 'Home', House], ['add', 'Add Sale', PlusCircle], ['daily', 'Daily', CalendarDays], ['monthly', 'Monthly', CalendarRange], ['yearly', 'Yearly', BarChart3]];

export default function App() {
  const [tab, setTab] = useState('home');
  const screen = { home: <HomeScreen go={setTab} />, add: <AddSale />, daily: <Daily />, monthly: <Monthly />, yearly: <Yearly />, history: <HistoryScreen /> }[tab];
  return (
    <div className="mx-auto max-w-md min-h-screen pb-28 px-4 pt-5">
      {screen}
      <nav className="fixed bottom-0 inset-x-0 bg-white border-t border-slate-200" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="mx-auto max-w-md grid grid-cols-5 items-end">
          {TABS.map(([id, label, Icon]) => id === 'add' ? (
            <button key={id} onClick={() => setTab(id)} className="flex flex-col items-center pb-2 -mt-5">
              <span className={`rounded-full p-3.5 text-white shadow-lg ${tab === id ? 'bg-green-800' : 'bg-green-700'}`}><Icon size={30} /></span>
              <span className="text-xs font-bold text-green-800 mt-1">{label}</span>
            </button>
          ) : (
            <button key={id} onClick={() => setTab(id)} className={`flex flex-col items-center py-2 ${tab === id ? 'text-green-700' : 'text-slate-500'}`}>
              <Icon size={24} /><span className="text-xs font-medium mt-1">{label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
