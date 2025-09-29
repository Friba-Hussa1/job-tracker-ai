'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { loadModel, computeMatch, simpleGapAnalysis } from '@/lib/ai';


type Job = {
  id: string;
  user_id: string;
  created_at: string;
  updated_at: string | null;
  title: string;
  company: string | null;
  description: string;
  resume_text: string | null;
  application_date: string | null;
  status: 'Applied' | 'Interview' | 'Declined' | 'Hired';
  ai_match: number | null;
  ai_gaps: string | null;
};

export default function DashboardPage() {
  const router = useRouter();

  // auth/session
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  // jobs state
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  // form state (create)
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [description, setDescription] = useState('');
  const [resumeText, setResumeText] = useState('');
  const [applicationDate, setApplicationDate] = useState('');
  const [status, setStatus] = useState<Job['status']>('Applied');

  // AI state
  const [runningId, setRunningId] = useState<string | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);

  // ---------- auth ----------
  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession();
      const session = data.session;
      if (!session) {
        router.replace('/login');
        return;
      }
      setUserId(session.user.id);
      setUserEmail(session.user.email ?? null);
    })();
  }, [router]);

  // ---------- load jobs ----------
  async function loadJobs() {
    setLoading(true);
    setErr(null);
    const { data, error } = await supabase
      .from('jobs')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) setErr(error.message);
    else setJobs((data as Job[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    if (userId) {
      loadJobs();
      // Preload the AI model after auth is confirmed
      (async () => {
        try {
          await loadModel();
          setModelReady(true);
        } catch (e: any) {
          console.error('Model load error:', e);
          setModelError(e?.message || 'Failed to load AI model.');
        }
      })();
    }
  }, [userId]);

  // ---------- create ----------
  async function createJob(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!userId) return;

    if (title.trim().length < 2) return setErr('Title must be at least 2 characters.');
    if (description.trim().length < 20) return setErr('Description must be at least 20 characters.');

    const { error } = await supabase.from('jobs').insert([
      {
        user_id: userId, // required by RLS policy
        title: title.trim(),
        company: company.trim() || null,
        description: description.trim(),
        resume_text: resumeText.trim() || null,
        status,
        application_date: applicationDate || null,
      },
    ]);

    if (error) {
      setErr(error.message);
    } else {
      // reset form + refresh list
      setTitle('');
      setCompany('');
      setDescription('');
      setResumeText('');
      setApplicationDate('');
      setStatus('Applied');
      await loadJobs();
    }
  }

  // ---------- update status inline ----------
  async function updateStatus(id: string, next: Job['status']) {
    setErr(null);
    const { error } = await supabase
      .from('jobs')
      .update({ status: next, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) setErr(error.message);
    else loadJobs();
  }

  // ---------- delete ----------
  async function deleteJob(id: string) {
    if (!confirm('Delete this job?')) return;
    const { error } = await supabase.from('jobs').delete().eq('id', id);
    if (error) setErr(error.message);
    else loadJobs();
  }

  // ---------- AI match ----------
async function checkMatch(job: Job) {
  try {
    if (!job.description || !job.resume_text) {
      alert('Please add both job description and resume text first.');
      return;
    }
    setRunningId(job.id);

    // try to preload model (no-op if fallback)
    await loadModel().catch(() => {});

    const pct = await computeMatch(job.description, job.resume_text);
    const gaps = simpleGapAnalysis(job.description, job.resume_text);

    const { error } = await supabase
      .from('jobs')
      .update({
        ai_match: pct,
        ai_gaps: JSON.stringify(gaps),
        updated_at: new Date().toISOString(),
      })
      .eq('id', job.id);

    if (error) setErr(error.message);
    else await loadJobs();
  } catch (e) {
    console.error('AI match error:', e);
    alert('AI match failed. Check console for details.');
  } finally {
    setRunningId(null);
  }
}

  // daily create count (client-side hint only)
  const todayCount = useMemo(
    () =>
      jobs.filter(
        (j) => new Date(j.created_at).toDateString() === new Date().toDateString()
      ).length,
    [jobs]
  );
  const canCreate = todayCount < 5;

  async function logout() {
    await supabase.auth.signOut();
    router.replace('/login');
  }

  if (!userId) return <p className="p-4">Checking session…</p>;

  return (
    <section className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm text-gray-600">Signed in as {userEmail}</p>
        </div>
        <button onClick={logout} className="rounded bg-black px-3 py-2 text-white">
          Logout
        </button>
      </div>

      {!modelReady && (
        <div className="rounded border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-800">
          Loading AI model in your browser… (first time can take a bit). You can still add jobs meanwhile.
          {modelError && <div className="mt-1 text-red-600">Error: {modelError}</div>}
        </div>
      )}

      {/* Create Job */}
      <div className="rounded-lg bg-white p-4 shadow">
        <h2 className="mb-3 text-lg font-semibold">Add a job</h2>
        {!canCreate && (
          <p className="mb-2 text-sm text-orange-700">
            You hit today’s free limit (5). Come back tomorrow.
          </p>
        )}
        {err && <p className="mb-2 text-sm text-red-600">{err}</p>}

        <form onSubmit={createJob} className="grid grid-cols-1 gap-3">
          <input
            className="rounded border p-2"
            placeholder="Job title *"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className="rounded border p-2"
            placeholder="Company"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
          />
          <textarea
            className="min-h-[120px] rounded border p-2"
            placeholder="Job description (paste) *"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <textarea
            className="min-h-[120px] rounded border p-2"
            placeholder="Resume text you used (paste here for now)"
            value={resumeText}
            onChange={(e) => setResumeText(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              className="rounded border p-2"
              value={status}
              onChange={(e) => setStatus(e.target.value as Job['status'])}
            >
              <option>Applied</option>
              <option>Interview</option>
              <option>Declined</option>
              <option>Hired</option>
            </select>
            <input
              className="rounded border p-2"
              type="date"
              value={applicationDate}
              onChange={(e) => setApplicationDate(e.target.value)}
            />
          </div>

          <button
            disabled={!canCreate}
            className="rounded bg-black px-4 py-2 text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            Create Job
          </button>
        </form>
      </div>

      {/* Jobs Table */}
      <div className="overflow-x-auto rounded-lg bg-white p-4 shadow">
        <h2 className="mb-3 text-lg font-semibold">Your jobs</h2>
        {loading ? (
          <p>Loading…</p>
        ) : jobs.length === 0 ? (
          <p className="text-sm text-gray-600">No jobs yet. Add your first one above.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b text-xs uppercase text-gray-500">
                <tr>
                    <th className="py-2">Title</th>
                    <th className="py-2">Company</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">Applied</th>
                    <th className="py-2">Match %</th>
                    <th className="py-2">Gaps</th>     {/* NEW */}
                    <th className="py-2">Actions</th>
                </tr>
            </thead>

            <tbody>
  {jobs.map((j) => (
    <tr key={j.id} className="border-b last:border-0 align-top">
      <td className="py-2">{j.title}</td>
      <td className="py-2">{j.company || '-'}</td>
      <td className="py-2">
        <select
          value={j.status}
          onChange={(e) =>
            updateStatus(j.id, e.target.value as Job['status'])
          }
          className="rounded border p-1"
        >
          <option>Applied</option>
          <option>Interview</option>
          <option>Declined</option>
          <option>Hired</option>
        </select>
      </td>
      <td className="py-2">{j.application_date || '-'}</td>
      <td className="py-2">{j.ai_match ?? '-'}</td>

      {/* NEW Gaps column */}
      <td className="py-2">
        {(() => {
          let arr: string[] = [];
          try {
            if (j.ai_gaps) arr = JSON.parse(j.ai_gaps);
          } catch {
            arr = j.ai_gaps ? [j.ai_gaps] : [];
          }
          return arr.length ? (
            <div className="flex flex-wrap gap-1 max-w-[260px]">
              {arr.map((g, i) => (
                <span
                  key={i}
                  className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] text-amber-800"
                >
                  {g}
                </span>
              ))}
            </div>
          ) : (
            <span className="text-xs text-gray-400">No gaps</span>
          );
        })()}
      </td>

      {/* Actions */}
      <td className="space-x-2 py-2">
        <button
          onClick={() => checkMatch(j)}
          disabled={runningId === j.id || !j.resume_text || !j.description}
          title={j.resume_text ? 'Run AI match' : 'Add resume text to enable'}
          className="rounded border px-2 py-1 disabled:opacity-50"
        >
          {runningId === j.id ? 'Running…' : 'Check Match'}
        </button>
        <button
          onClick={() => deleteJob(j.id)}
          className="rounded border px-2 py-1"
        >
          Delete
        </button>
      </td>
    </tr>
  ))}
</tbody>

          </table>
        )}
      </div>

      <p className="text-xs text-gray-500">
        Tip: For free MVP we paste resume text. Uploads come later.
      </p>
    </section>
  );
}
