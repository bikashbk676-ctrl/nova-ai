/** Pure scheduling rules (no database), so they are easy to test. */
export const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const toTime = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export const weekday = (date) => new Date(date + 'T12:00:00Z').getUTCDay(); // 0 = Sunday

export const DEFAULT_PROFILE = {
  wake: '05:00', bed: '20:30', collegeStart: '07:00', collegeEnd: '12:00', commute: 30,
  collegeDays: [0, 1, 2, 3, 4, 5], restDays: [3, 6], gaming: [60, 60, 60, 60, 60, 60, 60],
  gameBreakEvery: 30, windDown: 30, level: 'beginner', announce: 'ne', location: null,
};

export function sleepInfo(wake, bed) {
  const minutes = (toMin(wake) - toMin(bed) + 1440) % 1440;
  const hours = Math.round((minutes / 60) * 10) / 10;
  return {
    hours,
    enough: minutes >= 480,
    note: minutes >= 480 ? `${hours} hours of sleep opportunity.` : `${hours} hours is less than the 8–10 hours recommended for teenagers (adults need at least 7). Going to bed by ${toTime((toMin(wake) - 510 + 1440) % 1440)} gives 8.5 hours.`,
  };
}

const NAMES = {
  wake: ['Wake up', 'उठ्ने समय', 'wake'], freshen: ['Freshen up and light stretching', 'हातमुख धुने र हल्का स्ट्रेचिङ', 'health'],
  english: ['English speaking practice', 'अंग्रेजी बोल्ने अभ्यास', 'english'], vocab: ['Learn 5 new English words', '५ वटा नयाँ अंग्रेजी शब्द', 'english'],
  breakfast: ['Breakfast', 'बिहानको खाजा', 'meal'], commute: ['College preparation and commute', 'कलेजको तयारी र यात्रा', 'college'],
  college: ['College', 'कलेज', 'college'], lunch: ['Lunch and rest', 'खाना र आराम', 'meal'],
  revision: ['College subject revision', 'विषय दोहोर्‍याउने', 'study'], homework: ['Homework and assignments', 'गृहकार्य', 'homework'],
  skill: ['Learn a new skill', 'नयाँ सीप सिक्ने', 'skill'], workout: ['Home workout (optional)', 'घरमा व्यायाम (इच्छा भए)', 'workout'],
  snacks: ['Snacks and relaxation', 'खाजा र आराम', 'meal'], project: ['Personal projects and coding', 'आफ्नै प्रोजेक्ट र कोडिङ', 'project'],
  gaming: ['Gaming and entertainment', 'गेम र मनोरञ्जन', 'gaming'], dinner: ['Dinner', 'बेलुकाको खाना', 'meal'],
  family: ['Family and personal time', 'परिवार र आफ्नो समय', 'personal'], prepare: ["Prepare tomorrow's tasks", 'भोलिको तयारी', 'personal'],
  free: ['Free time', 'खाली समय', 'rest'], sleep: ['Bedtime', 'सुत्ने समय', 'sleep'],
};

/** One day type ("college" or "free"). Sleep, meals and rest are never shortened. */
function dayPlan(p, kind, gamingMinutes) {
  const blocks = [], warnings = [];
  const add = (key, start, duration) => { if (duration > 0) { const [title, titleNe, category] = NAMES[key]; blocks.push({ key, title, titleNe, category, time: toTime(start), duration }); } };
  const wake = toMin(p.wake), bed = toMin(p.bed);
  const leave = toMin(p.collegeStart) - p.commute;

  add('wake', wake, 15);
  let at = wake + 15;
  const morning = [['freshen', 15], ['english', 20], ['vocab', 20], ['breakfast', 20]];
  const moved = [];
  if (kind === 'college') {
    // Early college: move vocabulary, then speaking practice, to the afternoon. Breakfast stays.
    for (const key of ['vocab', 'english']) {
      if (at + morning.reduce((n, m) => n + m[1], 0) > leave) { const i = morning.findIndex((m) => m[0] === key); moved.push(morning.splice(i, 1)[0]); }
    }
    if (at + morning.reduce((n, m) => n + m[1], 0) > leave) warnings.push('College starts too early to fit breakfast after this wake-up time. Check the wake-up and travel times.');
  }
  for (const [key, d] of morning) { add(key, at, d); at += d; }

  let lunch = 12 * 60;
  if (kind === 'college') {
    add('commute', leave, p.commute);
    add('college', toMin(p.collegeStart), toMin(p.collegeEnd) - toMin(p.collegeStart));
    lunch = toMin(p.collegeEnd) + p.commute;
  } else if (lunch > at) add('free', at, lunch - at);
  add('lunch', lunch, 60);

  // [key, preferred, minimum]
  const list = [...moved.map(([k, d]) => [k, d, d]).reverse(), ['revision', 60, 30], ['homework', 60, 30], ['skill', 30, 0], ['workout', 30, 0], ['snacks', 30, 30],
    ['project', 60, 0], ['gaming', gamingMinutes, 0], ['dinner', 30, 30], ['family', 30, 0], ['prepare', 30, 15]].map(([key, want, min]) => ({ key, d: want, min: Math.min(min, want) }));
  const start = lunch + 60;
  let excess = list.reduce((n, b) => n + b.d, 0) - (bed - start);
  for (const key of ['project', 'skill', 'workout', 'family', 'revision', 'homework', 'gaming', 'prepare']) {
    if (excess <= 0) break;
    const b = list.find((x) => x.key === key);
    const cut = Math.min(excess, b.d - b.min);
    b.d -= cut; excess -= cut;
  }
  if (excess > 0) {
    warnings.push('College ends too late to fit everything before bedtime. Some study blocks were left out; dinner and sleep were kept.');
    // Last resort: leave whole blocks out rather than push dinner or sleep later.
    for (const key of ['vocab', 'english', 'prepare', 'revision', 'homework', 'snacks']) {
      if (excess <= 0) break;
      const b = list.find((x) => x.key === key);
      if (b) { excess -= b.d; b.d = 0; }
    }
  }
  let t = start;
  for (const b of list) {
    // Keep dinner near 7 PM when the afternoon has spare time.
    if (b.key === 'dinner' && t < 19 * 60) { const rest = list.filter((x) => ['dinner', 'family', 'prepare'].includes(x.key)).reduce((n, x) => n + x.d, 0); const dinner = Math.min(19 * 60, bed - rest); if (dinner > t) { add('free', t, dinner - t); t = dinner; } }
    add(b.key, t, b.d); t += b.d;
  }
  add('sleep', bed, (wake - bed + 1440) % 1440);
  return { blocks: blocks.filter((b) => b.key === 'sleep' || toMin(b.time) < bed), warnings };
}

export function generateRoutine(p) {
  const out = [], warnings = new Set();
  const groups = [['college', p.collegeDays], ['free', [0, 1, 2, 3, 4, 5, 6].filter((d) => !p.collegeDays.includes(d))]];
  for (const [kind, days] of groups) {
    // Days with different gaming allowances or workout rest days get their own blocks.
    const variants = new Map();
    for (const d of days) { const k = `${p.gaming[d]}-${p.restDays.includes(d) ? 'rest' : 'move'}`; variants.set(k, [...(variants.get(k) || []), d]); }
    for (const vdays of variants.values()) {
      const plan = dayPlan(p, kind, p.gaming[vdays[0]]);
      plan.warnings.forEach((w) => warnings.add(w));
      for (const b of plan.blocks) {
        if (b.key === 'workout' && p.restDays.includes(vdays[0])) Object.assign(b, { title: 'Rest and recovery', titleNe: 'आराम र रिकभरी', category: 'rest' });
        const same = out.find((x) => x.key === b.key && x.kind === kind && x.time === b.time && x.duration === b.duration && x.title === b.title);
        if (same) same.days.push(...vdays);
        else out.push({ ...b, kind, routineKey: `${kind}:${b.key}`, days: [...vdays] });
      }
    }
  }
  return { blocks: out, warnings: [...warnings] };
}

const MUST_DO = ['study', 'homework', 'english', 'exam'];
const OPTIONAL = ['skill', 'project', 'workout'];

/**
 * Fits missed study work into what is left of today. Meals, breaks, family time, gaming and
 * sleep are never moved; only optional blocks may give way. Anything that does not fit moves to tomorrow.
 */
export function reorganize(occurrences, now, bed, windDown) {
  const end = (o) => toMin(o.time) + o.duration;
  const open = occurrences.filter((o) => o.status === 'pending' && o.time && !['sleep', 'wake'].includes(o.category));
  const missed = open.filter((o) => end(o) <= now);
  const limit = toMin(bed) - windDown;
  const taken = open.filter((o) => end(o) > now && !OPTIONAL.includes(o.category) && o.category !== 'rest')
    .map((o) => [toMin(o.time), end(o), o]);
  const moves = [];
  for (const m of missed.filter((x) => MUST_DO.includes(x.category))) {
    let placed = null;
    for (let d = m.duration; !placed && d >= Math.min(20, m.duration); d -= 10) {
      for (let s = Math.ceil(now / 5) * 5; s + d <= limit; s += 5) {
        if (!taken.some(([a, b]) => s < b && s + d > a)) { placed = { id: m.id, title: m.title, action: 'move', time: toTime(s), duration: d }; taken.push([s, s + d]); break; }
      }
    }
    moves.push(placed || { id: m.id, title: m.title, action: 'tomorrow' });
  }
  // Optional blocks that the moved work now overlaps are simply let go for today.
  const used = moves.filter((x) => x.action === 'move').map((x) => [toMin(x.time), toMin(x.time) + x.duration]);
  for (const o of open) {
    const overlaps = OPTIONAL.includes(o.category) && end(o) > now && used.some(([a, b]) => toMin(o.time) < b && end(o) > a);
    if (overlaps || (OPTIONAL.includes(o.category) && end(o) <= now)) moves.push({ id: o.id, title: o.title, action: 'skip' });
  }
  return moves;
}
