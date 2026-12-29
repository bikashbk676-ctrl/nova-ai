import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, today, pretty, useData, useApp } from '../lib.js';
import Chat from '../components/Chat.jsx';
import { ActionButton, Alert, Bar, Card, Form, Loading, Page, Tabs } from '../components/ui.jsx';

const SUBJECTS = { english: 'English', math: 'Mathematics', cs: 'Computer Science' };
const TABS = ['Daily lesson', 'Quiz', 'Homework', 'English practice', 'Exam prep', 'Progress'];

export default function Study() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState(TABS[0]);
  const [subject, setSubject] = useState(Object.hasOwn(SUBJECTS, params.get('subject')) ? params.get('subject') : 'english');
  const picker = (
    <div className="chips">{Object.entries(SUBJECTS).map(([k, v]) => <button key={k} aria-pressed={k === subject} onClick={() => setSubject(k)}>{v}</button>)}</div>
  );
  return (
    <Page title="AI Study Teacher" subtitle="Learn a little every day.">
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      {tab === 'Daily lesson' && <>{picker}<Lesson key={subject} subject={subject} onQuiz={() => setTab('Quiz')} /></>}
      {tab === 'Quiz' && <>{picker}<Quiz key={subject} subject={subject} /></>}
      {tab === 'Homework' && <Card title="Homework helper" className="chat-card"><p className="muted">Type your question. NOVA explains the method step by step.</p><Chat key="hw" mode="homework" /></Card>}
      {tab === 'English practice' && <Card title="English conversation practice" className="chat-card"><p className="muted">Write or speak in English and NOVA corrects you gently.</p><Chat key="en" mode="english" /></Card>}
      {tab === 'Exam prep' && <Exams />}
      {tab === 'Progress' && <Progress />}
    </Page>
  );
}

function Lesson({ subject, onQuiz }) {
  const date = today();
  const lesson = useData(`/study/lesson?subject=${subject}&date=${date}`);
  const d = lesson.data;
  if (!d) return <Card><Loading {...lesson} retry={lesson.reload} /></Card>;
  return (
    <Card title={d.title} action={<small className="pill">{d.source === 'ai' ? 'AI lesson' : 'Built-in lesson'}</small>}>
      <p>{d.explanation}</p>
      <p lang="ne" className="nepali">{d.nepali}</p>
      <p><strong>Practice:</strong> {d.practice}</p>
      <div className="row">
        <ActionButton className="btn primary" disabled={d.completed} run={async () => { await api('/study/lesson/complete', { method: 'POST', body: { subject, date, title: d.title } }); await lesson.reload(); }}>
          {d.completed ? '✓ Completed' : 'Mark complete'}
        </ActionButton>
        <button className="btn" onClick={onQuiz}>Take a quiz</button>
      </div>
    </Card>
  );
}

function Quiz({ subject }) {
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const start = async (topic = '') => {
    const q = await api('/study/quiz', { method: 'POST', body: { subject, topic } });
    setQuiz(q); setAnswers({}); setResult(null);
  };
  return (
    <>
      <Card title={`${SUBJECTS[subject]} quiz`}>
        <ActionButton className="btn primary" run={() => start()}>{quiz ? 'New quiz' : 'Start quick quiz'}</ActionButton>
        <Form onSubmit={({ topic }) => start(topic)} className="form inline">
          <input name="topic" required maxLength={100} placeholder="Or any topic (uses AI)" aria-label="Quiz topic" />
          <button className="btn">Generate</button>
        </Form>
      </Card>
      {quiz && (
        <Card>
          {quiz.questions.map((q, i) => (
            <fieldset key={`${quiz.id}-${i}`} className="question" disabled={Boolean(result)}>
              <legend>{i + 1}. {q.q}</legend>
              {q.options.map((o, j) => {
                const mark = result && (result.results[i].answer === j ? 'right' : answers[i] === j ? 'wrong' : '');
                return <label key={j} className={`option ${mark || ''}`}><input type="radio" name={`q${i}`} checked={answers[i] === j} onChange={() => setAnswers({ ...answers, [i]: j })} />{o}</label>;
              })}
              {result && <small className="muted">{result.results[i].correct ? '✓ Correct. ' : '✗ '}{result.results[i].why}</small>}
            </fieldset>
          ))}
          {result ? <h2>Score: {result.score} / {result.total}</h2> : (
            <ActionButton className="btn primary" disabled={Object.keys(answers).length < quiz.questions.length}
              run={async () => setResult(await api(`/study/quiz/${quiz.id}/submit`, { method: 'POST', body: { date: today(), answers: quiz.questions.map((_, i) => answers[i]) } }))}>
              Submit answers
            </ActionButton>
          )}
        </Card>
      )}
    </>
  );
}

function Exams() {
  const { toast } = useApp();
  const exams = useData('/exams');
  return (
    <div className="grid">
      <Card title="Add an exam">
        <Form onSubmit={async (body) => { await api('/exams', { method: 'POST', body }); await exams.reload(); }}>
          <label>Exam name<input name="name" required maxLength={100} /></label>
          <label>Date<input name="date" type="date" required min={today()} /></label>
          <label>Topics (comma or new line)<textarea name="topics" required rows={3} maxLength={800} /></label>
          <button className="btn primary">Save exam</button>
        </Form>
      </Card>
      <Card title="Upcoming exams">
        {!exams.data ? <Loading {...exams} retry={exams.reload} /> : !exams.data.length ? <p className="muted">No exams yet.</p> : exams.data.map((e) => {
          const days = Math.round((Date.parse(e.date) - Date.parse(today())) / 86400000);
          return (
            <div key={e.id} className="meter">
              <div className="between"><strong>{e.name}</strong><small className="pill">{days > 0 ? `${days} days left` : days === 0 ? 'Today' : 'Past'}</small></div>
              <small className="muted">{pretty(e.date)} · {e.topics.join(', ')}</small>
              <div className="row">
                <ActionButton disabled={e.planned || days < 1} run={async () => { const r = await api(`/exams/${e.id}/plan`, { method: 'POST', body: { date: today() } }); toast(`Added ${r.added} study sessions to your timetable.`); await exams.reload(); }}>
                  {e.planned ? '✓ In timetable' : 'Make study plan'}
                </ActionButton>
                <ActionButton run={async () => { if (window.confirm(`Delete ${e.name}?`)) { await api(`/exams/${e.id}`, { method: 'DELETE' }); await exams.reload(); } }}>Delete</ActionButton>
              </div>
            </div>
          );
        })}
      </Card>
    </div>
  );
}

function Progress() {
  const p = useData(`/study/progress?date=${today()}`);
  if (!p.data) return <Card><Loading {...p} retry={p.reload} /></Card>;
  return (
    <div className="grid">
      {p.data.subjects.map((s) => (
        <Card key={s.key} title={s.label}>
          <p className="stat">{s.accuracy === null ? '—' : `${s.accuracy}%`}</p>
          <Bar value={s.accuracy || 0} label={s.label} />
          <p className="muted">{s.lessons} lessons · {s.quizzes} quizzes</p>
        </Card>
      ))}
      <Card title="Recommended next"><ul className="list">{p.data.recommendations.map((r) => <li key={r.subject}>{r.text}</li>)}</ul><Alert /></Card>
    </div>
  );
}
