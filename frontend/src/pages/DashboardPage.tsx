import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../state/AuthContext';
import { useApi } from '../api/client';
import { ProgressBar } from '../components/ProgressBar';

interface CourseSummary {
  id: number;
  slug: string;
  title: string;
  description: string | null;
  total_units: number;
  completionPercent: number;
  enrolled: boolean;
}

function getGreeting(): { label: string; emoji: string } {
  const h = new Date().getHours();
  if (h < 12) return { label: 'Good morning', emoji: '☀️' };
  if (h < 17) return { label: 'Good afternoon', emoji: '🌤️' };
  return { label: 'Good evening', emoji: '🌙' };
}

function initials(name: string) {
  return name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const api = useApi();
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get<CourseSummary[]>('/courses');
        setCourses(res.data);
      } catch {
        // silent fail
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [api]);

  useEffect(() => {
    if (user?.role !== 'student') return;
    void api.post('/activity/ping').catch(() => undefined);
  }, [api, user?.role]);

  const enrolledCourses = courses.filter((c) => c.enrolled);
  const { label, emoji } = getGreeting();

  const totalUnitsCompleted = enrolledCourses.reduce((sum, c) => {
    return sum + Math.round((c.completionPercent / 100) * c.total_units);
  }, 0);
  const avgProgress =
    enrolledCourses.length > 0
      ? Math.round(
          enrolledCourses.reduce((s, c) => s + c.completionPercent, 0) / enrolledCourses.length
        )
      : 0;

  return (
    <div className="space-y-8">
      {/* ── Hero ── */}
      <section
        className="relative overflow-hidden rounded-2xl p-6 md:p-8 fade-in-up"
        style={{
          background:
            'linear-gradient(135deg, #6C63FF 0%, #4f46e5 40%, #0ea5e9 100%)',
        }}
      >
        {/* decorative blobs */}
        <span className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <span className="pointer-events-none absolute -bottom-8 left-1/3 h-32 w-32 rounded-full bg-white/10 blur-2xl" />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          {/* left */}
          <div className="flex items-center gap-4">
            {/* avatar */}
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-xl font-bold text-white shadow-inner backdrop-blur-sm">
              {user?.name ? initials(user.name) : '?'}
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-widest text-white/70">
                {emoji} {label}
              </p>
              <h1 className="mt-0.5 text-2xl font-bold text-white leading-tight">
                {user?.name}
              </h1>
              <p className="mt-1 text-sm text-white/80">
                {enrolledCourses.length === 0
                  ? 'Ready to start your AI learning journey?'
                  : `${enrolledCourses.length} course${enrolledCourses.length > 1 ? 's' : ''} in progress · keep it up!`}
              </p>
            </div>
          </div>

          {/* stat chips */}
          {enrolledCourses.length > 0 && (
            <div className="flex gap-3 sm:flex-col sm:items-end">
              <div className="rounded-xl bg-white/15 px-4 py-2 text-center backdrop-blur-sm">
                <p className="text-xl font-bold text-white">{totalUnitsCompleted}</p>
                <p className="text-[0.65rem] uppercase tracking-wide text-white/70">Units done</p>
              </div>
              <div className="rounded-xl bg-white/15 px-4 py-2 text-center backdrop-blur-sm">
                <p className="text-xl font-bold text-white">{avgProgress}%</p>
                <p className="text-[0.65rem] uppercase tracking-wide text-white/70">Avg progress</p>
              </div>
            </div>
          )}
        </div>

        {/* CTA row */}
        <div className="relative mt-6 flex flex-wrap gap-3">
          <Link
            to="/courses"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-indigo-700 shadow transition hover:bg-white/90"
          >
            Browse courses
          </Link>
          {enrolledCourses.length > 0 && (
            <Link
              to={`/courses/${enrolledCourses[0].slug}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/40 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
            >
              Resume last course →
            </Link>
          )}
        </div>
      </section>

      {/* ── Course list / empty state ── */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="skeleton h-36" />
          <div className="skeleton h-36" />
        </div>
      ) : enrolledCourses.length === 0 ? (
        <div className="card-elevated flex flex-col items-center gap-4 p-10 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-3xl">
            🎓
          </div>
          <div>
            <p className="text-base font-semibold text-slate-900 dark:text-slate-50">
              No courses yet
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Pick a course below and click <strong>Enroll</strong> to get started.
            </p>
          </div>
          <Link to="/courses" className="btn-primary px-6 py-2.5 text-sm">
            Explore courses
          </Link>
        </div>
      ) : (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
            Your courses
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {enrolledCourses.map((c) => {
              const completedUnits = c.total_units
                ? Math.round((c.completionPercent / 100) * c.total_units)
                : 0;
              const remaining = c.total_units - completedUnits;
              return (
                <div
                  key={c.id}
                  className="card-elevated group flex flex-col gap-4 p-5 transition-transform duration-300 hover:-translate-y-1"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-lg font-bold text-primary">
                      {c.title[0]}
                    </div>
                    <span
                      className={`mt-0.5 rounded-full px-2.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide ${
                        c.completionPercent === 100
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : c.completionPercent > 0
                          ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {c.completionPercent === 100
                        ? 'Completed'
                        : c.completionPercent > 0
                        ? 'In progress'
                        : 'Not started'}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                      {c.title}
                    </h3>
                    {c.description && (
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                        {c.description}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[0.7rem] text-slate-500 dark:text-slate-400">
                      <span>{completedUnits} / {c.total_units} units</span>
                      <span>{remaining > 0 ? `${remaining} left` : 'All done!'}</span>
                    </div>
                    <ProgressBar value={c.completionPercent} />
                  </div>

                  <div className="flex justify-end">
                    <Link to={`/courses/${c.slug}`} className="btn-primary">
                      {c.completionPercent === 100 ? 'Review' : c.completionPercent > 0 ? 'Resume →' : 'Start →'}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
