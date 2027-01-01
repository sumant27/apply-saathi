// Match scores, worked out in small slices so a long list never freezes the page
import { useEffect, useRef, useState } from 'preact/hooks';
import { matchJob } from '../core/match.js';
const cache = new Map();
let pv = '';
export function useScores(d) {
  const [, bump] = useState(0);
  const key = JSON.stringify([
    d.p.skills,
    d.p.headline,
    d.p.targetRoles,
    d.p.city,
    d.p.relocate,
    d.p.country,
    d.p.family,
    d.p.experience.map(e => [e.title, e.start, e.end, e.bullets]),
    d.p.extra,
    d.p.projects,
    d.p.summary
  ]);
  if (key !== pv) {
    pv = key;
    cache.clear();
  }
  const t = useRef(0);
  useEffect(() => {
    let on = true;
    const sign = j => [j.title, j.city, j.country, j.mode, j.years?.min, (j.text || '').length].join('|');
    const todo = d.jobs.filter(j => cache.get(j.id)?.sign !== sign(j));
    let shown = performance.now();
    const step = () => {
      if (!on) return;
      const end = performance.now() + 14;
      while (todo.length && performance.now() < end) {
        const j = todo.pop();
        cache.set(j.id, { ...matchJob(d.p, j), sign: sign(j) });
      }
      if (!todo.length || performance.now() - shown > 400) {
        shown = performance.now();
        bump(n => n + 1);
      }
      if (todo.length) t.current = setTimeout(step, 2);
    };
    if (todo.length) step();
    return () => {
      on = false;
      clearTimeout(t.current);
    };
  }, [d.jobs, key]);
  return cache;
}
