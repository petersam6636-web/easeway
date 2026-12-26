"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, ArrowRight, Check, CheckCircle2, GraduationCap, Plus, School, Sparkles, Trash2 } from "lucide-react";
import useApp from "@/lib/useApp";
import { supabase } from "@/lib/supabase-client";
import { STANDARD_BASIC_GRADING, STANDARD_SECONDARY_GRADING, type GradingRow } from "@/lib/grading";

type Row = GradingRow & { id: number };
type Choice = "standard" | "configured";

let uid = 0;
const withIds = (list: GradingRow[]): Row[] => list.map((r) => ({ ...r, id: ++uid }));
const show = (n: number) => (Number.isNaN(n) ? "" : n);
const read = (v: string) => (v === "" ? NaN : Number(v));
const field = "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10";
const ghost = "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-50";

function validate(rows: Row[]) {
  if (!rows.length) return "Add at least one grade.";
  for (const r of rows) {
    if (!Number.isInteger(r.min) || !Number.isInteger(r.max) || r.min < 0 || r.max > 100 || r.min > r.max)
      return "Each range needs whole numbers from 0 to 100, lowest first.";
    if (!String(r.grade).trim() || !String(r.description).trim()) return "Every grade needs a letter or number and a description.";
  }
  const s = [...rows].sort((a, b) => b.min - a.min);
  if (s[0].max !== 100) return "The highest range must reach 100.";
  if (s[s.length - 1].min !== 0) return "The lowest range must start at 0.";
  for (let i = 1; i < s.length; i++) {
    if (s[i].max >= s[i - 1].min) return "Two ranges overlap.";
    const from = s[i].max + 1;
    const to = s[i - 1].min - 1;
    if (from <= to) return from === to ? `Mark ${from} has no grade.` : `Marks ${from}–${to} have no grade.`;
  }
  return "";
}

export default function GradingKeyPage() {
  const router = useRouter();
  const { projectId } = useApp();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [level, setLevel] = useState("Basic School");
  const [custom, setCustom] = useState<Row[]>([]);
  const [test, setTest] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");

  const standard: Row[] = (level === "Secondary school" ? STANDARD_SECONDARY_GRADING : STANDARD_BASIC_GRADING)
    .map((r, i) => ({ ...r, id: -i - 1 }));
  const isCustom = choice === "configured";
  const rows = isCustom ? custom : standard;
  const sorted = [...rows].sort((a, b) => b.min - a.min);
  const problem = isCustom ? validate(custom) : "";
  const ready = !!choice && !problem && !loading;
  const match = test === "" ? null : rows.find((r) => Number(test) >= r.min && Number(test) <= r.max);

  useEffect(() => {
    if (!projectId) {
      setLoading(false);
      setError("Project information is missing. Please create the project again.");
      return;
    }
    setError("");
    setLoading(true);
    void (async () => {
      try {
        const { data, error: loadError } = await supabase
          .from("projects")
          .select("level, method, grading_mode, grading_scale")
          .eq("id", projectId)
          .maybeSingle();
        if (loadError) throw loadError;
        if (!data) return;
        setLevel(String(data.level ?? "").trim().toLowerCase() === "secondary school" ? "Secondary school" : "Basic School");
        const mode: Choice = data.grading_mode === "configured" ? "configured" : "standard";
        setChoice(mode);
        if (mode === "configured" && Array.isArray(data.grading_scale)) {
          setCustom(withIds(data.grading_scale.map((r: GradingRow) => ({
            min: Number(r.min), max: Number(r.max), grade: String(r.grade), description: String(r.description),
          }))));
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load project grading settings.");
      } finally {
        setLoading(false);
      }
    })();
  }, [projectId]);

  const update = (id: number, key: keyof GradingRow, value: string | number) =>
    setCustom((list) => list.map((r) => (r.id === id ? { ...r, [key]: value } : r)));

  // New rows fill the highest uncovered marks first
  const addGrade = () =>
    setCustom((list) => {
      const used = (m: number) => list.some((r) => m >= r.min && m <= r.max);
      let max = 100;
      while (max >= 0 && used(max)) max--;
      let min = max;
      while (min > 0 && max - min < 9 && !used(min - 1)) min--;
      const range = max < 0 ? { min: NaN, max: NaN } : { min, max };
      return [...list, { ...range, grade: "", description: "", id: ++uid }];
    });

  const save = async () => {
    if (!projectId || !ready) return;
    setSaving(true);
    setError("");
    try {
      const scale = sorted.map((r) => ({
        min: r.min, max: r.max, grade: String(r.grade).trim().toUpperCase(), description: String(r.description).trim(),
      }));
      const { error: updateError } = await supabase
        .from("projects")
        .update({ grading_mode: choice, grading_scale: isCustom ? scale : null })
        .eq("id", projectId);
      if (updateError) throw updateError;
      router.push("/home/project/process");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the grading key.");
      setConfirm(false);
    } finally {
      setSaving(false);
    }
  };

  const options = [
    { key: "standard" as const, Icon: School, title: "Use standard", text: level === "Secondary school" ? "Easeway JHS A–F key, ready to use" : "Easeway Basic School key, ready to use", on: "border-blue-500 bg-blue-50 ring-4 ring-blue-500/10", icon: "bg-blue-100 text-blue-700" },
    { key: "configured" as const, Icon: Sparkles, title: "My school's key", text: "Set your own marks, grades and remarks", on: "border-violet-500 bg-violet-50 ring-4 ring-violet-500/10", icon: "bg-violet-100 text-violet-700" },
  ];

  return (
    <main className="min-h-[calc(100vh-80px)] bg-gradient-to-br from-blue-50 via-white to-violet-50 px-3 py-4 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-4">
        <button type="button" onClick={() => router.back()} className="inline-flex items-center gap-2 rounded-lg py-1.5 text-sm font-semibold text-slate-500 hover:text-blue-700">
          <ArrowLeft size={17} /> Back
        </button>

        <header className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-lg shadow-blue-200">
            <GraduationCap size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">How should marks be graded?</h1>
            <p className="text-sm text-slate-500">{level}. This key appears on every report card.</p>
          </div>
        </header>

        <div role="radiogroup" aria-label="Grading system" className="grid grid-cols-2 gap-3">
          {options.map(({ key, Icon, title, text, on, icon }) => (
            <button key={key} type="button" role="radio" aria-checked={choice === key} disabled={loading}
              onClick={() => setChoice(key)}
              className={`rounded-2xl border p-4 text-left transition active:scale-[0.98] disabled:opacity-50 ${choice === key ? on : "border-slate-200 bg-white hover:-translate-y-0.5 hover:shadow-md"}`}>
              <span className="flex items-center justify-between">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${icon}`}><Icon size={19} /></span>
                {choice === key && <CheckCircle2 size={22} className={key === "standard" ? "text-blue-600" : "text-violet-600"} />}
              </span>
              <span className="mt-3 block text-sm font-bold text-slate-900 sm:text-base">{title}</span>
              <span className="mt-1 block text-xs leading-5 text-slate-500">{text}</span>
            </button>
          ))}
        </div>

        {loading && <div className="h-48 animate-pulse rounded-3xl bg-white" />}

        {!loading && choice && (
          <section className="rounded-3xl bg-white p-4 shadow-[0_24px_70px_-30px_rgba(15,23,42,0.28)] sm:p-6">
            <h2 className="font-bold text-slate-900">Marks covered</h2>
            <div className={`relative mt-3 h-10 overflow-hidden rounded-xl ${isCustom ? "bg-red-100" : "bg-slate-100"}`}>
              {sorted.filter((r) => r.max >= r.min).map((r, i) => (
                <div key={r.id} title={`${r.min}–${r.max}`}
                  className={`absolute inset-y-0 flex items-center justify-center overflow-hidden text-xs font-bold uppercase text-white transition-all duration-300 ${isCustom ? (i % 2 ? "bg-violet-500" : "bg-violet-700") : (i % 2 ? "bg-blue-500" : "bg-blue-700")}`}
                  style={{ left: `${(r.min / 101) * 100}%`, width: `${((r.max - r.min + 1) / 101) * 100}%` }}>
                  {r.grade}
                </div>
              ))}
            </div>
            <div className="mt-1 flex justify-between text-xs text-slate-400"><span>0</span><span>50</span><span>100</span></div>

            <div className="mt-4 flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
              <label htmlFor="test" className="text-sm font-bold text-slate-700">Try a mark</label>
              <input id="test" type="number" inputMode="numeric" min={0} max={100} placeholder="67" value={test}
                onChange={(e) => setTest(e.target.value)} className={`${field} !w-24`} />
              <p aria-live="polite" className="text-sm font-bold text-slate-900">
                {match ? <><span className="text-xl uppercase text-blue-700">{match.grade}</span> {match.description}</> : test && "No grade"}
              </p>
            </div>

            <ul className="mt-4 space-y-2">
              {(isCustom ? custom : sorted).map((r) => isCustom ? (
                <li key={r.id} className="grid grid-cols-[64px_1fr_44px] gap-2 rounded-2xl border border-slate-200 p-3 sm:grid-cols-[64px_1fr_80px_80px_44px]">
                  <input aria-label="Grade" placeholder="A" value={r.grade} onChange={(e) => update(r.id, "grade", e.target.value)} className={`${field} text-center uppercase`} />
                  <input aria-label="Description" placeholder="Excellent" value={r.description} onChange={(e) => update(r.id, "description", e.target.value)} className={field} />
                  <button type="button" aria-label="Remove grade" onClick={() => setCustom((l) => l.filter((x) => x.id !== r.id))}
                    className="flex items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600 sm:order-last">
                    <Trash2 size={17} />
                  </button>
                  <div className="col-span-3 grid grid-cols-2 gap-2 sm:col-span-2">
                    <input type="number" inputMode="numeric" aria-label="From mark" placeholder="From" value={show(r.min)} onChange={(e) => update(r.id, "min", read(e.target.value))} className={field} />
                    <input type="number" inputMode="numeric" aria-label="To mark" placeholder="To" value={show(r.max)} onChange={(e) => update(r.id, "max", read(e.target.value))} className={field} />
                  </div>
                </li>
              ) : (
                <li key={r.id} className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 font-bold text-blue-700">{r.grade}</span>
                  <span className="flex-1 text-sm font-semibold text-slate-900">{r.description}</span>
                  <span className="text-sm font-bold tabular-nums text-slate-500">{r.min}–{r.max}</span>
                </li>
              ))}
            </ul>

            {isCustom && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={addGrade} className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-700">
                  <Plus size={16} /> Add grade
                </button>
                {!custom.length && (
                  <button type="button" onClick={() => setCustom(withIds(standard))} className={ghost}>Start from standard key</button>
                )}
              </div>
            )}
          </section>
        )}

        <div className="sticky bottom-3 rounded-2xl border border-slate-100 bg-white/95 p-3 shadow-xl backdrop-blur">
          <p aria-live="polite" className={`mb-2 flex items-center gap-2 text-sm font-semibold ${error || (problem && custom.length) ? "text-red-700" : "text-slate-500"}`}>
            {ready && !error ? <Check size={16} /> : <AlertCircle size={16} />}
            {error || (loading ? "Loading your project..." : !choice ? "Choose a grading system." : problem || "All marks from 0 to 100 have a grade.")}
          </p>
          <button type="button" disabled={!ready || saving} onClick={() => { setError(""); setConfirm(true); }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">
            Save grading key <ArrowRight size={17} />
          </button>
        </div>
      </div>

      {confirm && (
        <div role="dialog" aria-modal="true" aria-labelledby="confirm-title"
          onKeyDown={(e) => e.key === "Escape" && !saving && setConfirm(false)}
          className="fixed inset-0 z-[10000] flex items-end justify-center bg-slate-950/55 p-3 backdrop-blur-md sm:items-center">
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl">
            <h2 id="confirm-title" className="text-lg font-bold text-slate-900">Use this grading key?</h2>
            <p className="mt-1 text-sm text-slate-500">{isCustom ? "Your school's key" : "Standard key"} with {rows.length} grades.</p>
            <ul className="my-4 max-h-60 space-y-1 overflow-y-auto text-sm text-slate-700">
              {sorted.map((r) => (
                <li key={r.id} className="flex justify-between"><span><b className="uppercase">{r.grade}</b> {r.description}</span><span>{r.min}–{r.max}</span></li>
              ))}
            </ul>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" autoFocus disabled={saving} onClick={() => setConfirm(false)} className={ghost}>Go back</button>
              <button type="button" disabled={saving} onClick={() => void save()} className="rounded-xl bg-blue-700 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50">
                {saving ? "Saving..." : "Yes, use it"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}