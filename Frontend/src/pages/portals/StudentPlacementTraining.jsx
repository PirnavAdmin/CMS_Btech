import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FiArrowLeft, FiArrowRight, FiAward, FiBookOpen, FiCalendar, FiCheckCircle, FiChevronRight, FiClock, FiCode, FiDownload, FiExternalLink, FiFileText, FiPlay, FiMonitor, FiTarget, FiUsers, FiX } from 'react-icons/fi'
import { getAuthStorage } from '../../auth/auth.js'
import { placementTrainingResourcesApi, profileApi } from '../../api/apiEndpoints.js'
import { aptitudeCategories, technicalTopics, studentLevels, mockInterviewTypes, placementTrainingContent } from '../../services/placementTrainingShared.js'
import './student-placement-training.css'

const tabs = [
  ['aptitude', 'Aptitude Preparation', FiMonitor], ['technical', 'Technical Interview Preparation', FiCode], ['mock', 'Mock Interviews', FiUsers],
]
const topics = aptitudeCategories.map(label => [label, label])
const questions = [
  { c:'Quantitative Aptitude', q:'A value rises from 80 to 100. What is the percentage increase?', a:['20%','25%','22.5%','15%'], correct:1, why:'The increase is 20; 20 ÷ 80 × 100 = 25%.' },
  { c:'Quantitative Aptitude', q:'If 5 workers finish a task in 12 days, how many days will 10 workers take at the same rate?', a:['4','5','6','8'], correct:2, why:'The work is 60 worker-days, so 10 workers need 6 days.' },
  { c:'Quantitative Aptitude', q:'What is the average of 12, 18 and 24?', a:['16','18','20','22'], correct:1, why:'(12 + 18 + 24) ÷ 3 = 18.' },
  { c:'Logical Reasoning', q:'Find the next number: 2, 6, 12, 20, 30, …', a:['36','40','42','44'], correct:2, why:'The increments are 4, 6, 8, 10, then 12; the next value is 42.' },
  { c:'Logical Reasoning', q:'All engineers are graduates. Some graduates are designers. Which is certain?', a:['All designers are engineers','Some engineers are designers','All engineers are graduates','No graduates are engineers'], correct:2, why:'This is stated directly; the designer overlap is not specified.' },
  { c:'Verbal Ability', q:'Choose the word closest in meaning to “concise”.', a:['Brief','Unclear','Formal','Detailed'], correct:0, why:'Concise means brief and expressed in few words.' },
  { c:'Verbal Ability', q:'Select the grammatically correct sentence.', a:['Each of the teams have a mentor.','Each of the teams has a mentor.','Each teams has a mentor.','Each team have a mentor.'], correct:1, why:'“Each” is singular, so it takes “has”.' },
  { c:'Mock Tests', q:'A train travels 150 km in 2.5 hours. What is its average speed?', a:['50 km/h','55 km/h','60 km/h','65 km/h'], correct:2, why:'150 ÷ 2.5 = 60 km/h.' },
]
const curriculum = {
  'C': ['Pointers, arrays, memory and functions', 'Explain the difference between stack and heap memory.', 'Write a function that reverses a string in place.'],
  'C++': ['Classes, inheritance, STL and modern C++', 'How do virtual functions support runtime polymorphism?', 'Use a map to count word frequencies.'],
  'C Programming': ['Pointers, arrays, memory and functions', 'Explain the difference between stack and heap memory.', 'Write a function that reverses a string in place.'],
  'C++ Programming': ['Classes, inheritance, STL and modern C++', 'How do virtual functions support runtime polymorphism?', 'Use a map to count word frequencies.'],
  Java: ['OOP, collections, exceptions and concurrency', 'Compare an interface with an abstract class.', 'Group a list of strings by their first character.'],
  Python: ['Core syntax, data structures and practical scripting', 'What makes a Python object mutable?', 'Return the first non-repeating character in a string.'],
  'Data Structures and Algorithms': ['Complexity, trees, graphs and problem solving', 'When would you choose a hash map over a sorted map?', 'Find two values in an array that sum to a target.'],
  'DBMS and SQL': ['Relational design, transactions and query writing', 'What is the purpose of database normalization?', 'Write a query to find the second-highest salary.'],
  'Operating Systems': ['Processes, memory, scheduling and synchronization', 'Explain the four necessary conditions for deadlock.', 'Describe a safe way to protect a shared counter.'],
  'Computer Networks': ['HTTP, TCP/IP, DNS and network fundamentals', 'How does TCP establish a connection?', 'Trace what happens after entering a URL in a browser.'],
  'Web Development': ['Browser fundamentals, APIs and application design', 'What problem does a same-origin policy solve?', 'Design an endpoint for paginated search results.'],
  'Coding Interview Questions': ['Practice explaining a solution and its complexity', 'How do you identify the right data structure for a problem?', 'Solve a sliding-window maximum subarray problem.'],
}
const interviewTypes = mockInterviewTypes
const dateInput = () => { const d = new Date(Date.now() + 86400000); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` }
const reminderStorageKey = () => `student-placement-practice-reminders:${getAuthStorage()?.getItem('btech-user-id') || 'current'}`

function Banner() { return <aside className="ptr-banner"><div className="ptr-banner-trophy"><FiAward /></div><div><h2>Prepare Better. Perform Greater!</h2><p>Sharpen your skills with our comprehensive training resources.</p></div><div className="ptr-campus" aria-hidden="true"><span>▰</span><span>▥</span><span>▰</span><span>▥</span><i /></div></aside> }

function PublishedResources() {
  const [resources, setResources] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    Promise.resolve().then(() => active ? placementTrainingResourcesApi.studentList() : [])
      .then(rows => { if (active) setResources(Array.isArray(rows) ? rows : []) })
      .catch(reason => { if (active) setError(reason?.message || 'Training resources could not be loaded.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  const download = async resource => {
    try {
      const response = await placementTrainingResourcesApi.studentDownload(resource.resourceId)
      const url = URL.createObjectURL(response.blob)
      const link = document.createElement('a')
      link.href = url; link.download = resource.fileName || resource.title || 'training-resource'
      document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (reason) { setError(reason?.message || 'Resource download failed.') }
  }
  const groups = [
    { title: 'Company question papers', rows: resources.filter(row => row.type === 'PREVIOUS_QUESTION_PAPER') },
    { title: 'Training resources', rows: resources.filter(row => row.type !== 'PREVIOUS_QUESTION_PAPER') }
  ]
  return <>
    {error && <p role="alert">{error}</p>}
    {loading ? <p role="status">Loading training resources...</p> : groups.map(({ title, rows }) =>
      <section className="ptr-company-papers" key={title} aria-label={title}>
        <header><div><h2><FiFileText /> {title}</h2></div></header>
        {rows.length ? <article><ul>{rows.map(resource => <li key={resource.resourceId}>
      <span><FiFileText /><span><strong>{resource.title}</strong><small>{resource.companyName}{resource.jobRole ? ` · ${resource.jobRole}` : ''}</small></span></span>
      {resource.fileName ? <button type="button" onClick={() => download(resource)}><FiDownload /> Download</button> : /^https?:\/\//i.test(resource.link) ? <a href={resource.link} target="_blank" rel="noreferrer"><FiExternalLink /> Open resource</a> : null}
    </li>)}</ul></article> : !error && <p>No materials published yet.</p>}
      </section>)}
  </>
}

function PublishedPaperList({ rows }) { return <section className="ptr-published-list"><h3>Published preparation materials</h3>{rows.length ? rows.map(row => <article key={row.id}><FiFileText /><div><strong>{row.title}</strong><small>{row.category || `${row.topic} · ${row.level}`} · {row.duration} min</small>{row.content && <p>{row.content}</p>}</div>{row.fileData && <a href={row.fileData} download={row.fileName}><FiDownload /> Download</a>}</article>) : <p className="ptr-empty">No published materials for this section yet.</p>}</section> }

export default function StudentPlacementTraining() {
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState(tabs.some(([id]) => id === params.get('tab')) ? params.get('tab') : 'aptitude')
  const [category, setCategory] = useState('Quantitative Aptitude')
  const [count, setCount] = useState(5)
  const [minutes, setMinutes] = useState(10)
  const [quiz, setQuiz] = useState(null)
  const [answer, setAnswer] = useState({})
  const [seconds, setSeconds] = useState(0)
  const [finished, setFinished] = useState(false)
  const [topic, setTopic] = useState('')
  const [level, setLevel] = useState(studentLevels[0])
  const [booking, setBooking] = useState({ type: interviewTypes[0], date: dateInput(), time: '10:00', duration: '30' })
  const [bookings, setBookings] = useState(() => { try { return JSON.parse(localStorage.getItem(reminderStorageKey()) || '[]') } catch { return [] } })
  const [notice, setNotice] = useState('')
  const [publishedContent, setPublishedContent] = useState({ papers: [], sessions: [] })
  useEffect(() => {
    let active = true
    const refreshTraining = async () => {
      const profileResult = await Promise.allSettled([profileApi.getProfile()])
      if (!active) return
      const profile = profileResult[0].status === 'fulfilled' ? profileResult[0].value : {}
      const authStorage = getAuthStorage()
      const branch = [profile.branchCode, profile.branch, profile.branchName, authStorage?.getItem('btech-user-branch')]
      const batch = [profile.batch, profile.academicYear, profile.academicYearName, profile.graduationYear, authStorage?.getItem('btech-user-batch')]
      try { const content = await placementTrainingContent.listStudentContent(branch, batch); if (active) setPublishedContent(content) }
      catch { if (active) setPublishedContent({ papers: [], sessions: [] }) }
    }
    refreshTraining()
    window.addEventListener('placement-training-content-updated', refreshTraining)
    window.addEventListener('focus', refreshTraining)
    window.addEventListener('storage', refreshTraining)
    return () => { active = false; window.removeEventListener('placement-training-content-updated', refreshTraining); window.removeEventListener('focus', refreshTraining); window.removeEventListener('storage', refreshTraining) }
  }, [])
  useEffect(() => { if (tab !== 'aptitude' || !quiz || finished) return; const timer = window.setInterval(() => setSeconds(value => { if (value <= 1) { setFinished(true); return 0 } return value - 1 }), 1000); return () => window.clearInterval(timer) }, [tab, quiz, finished])
  const available = useMemo(() => category === 'Mock Tests' ? questions : questions.filter(row => row.c === category || (category === 'Topic-wise Tests' && row.c !== 'Mock Tests')), [category])
  const startQuiz = () => { const rows = [...available].sort(() => Math.random() - .5).slice(0, Math.min(Number(count), available.length)); setQuiz(rows); setAnswer({}); setSeconds(Number(minutes) * 60); setFinished(false) }
  const score = quiz?.reduce((sum, row, index) => sum + (Number(answer[index]) === row.correct ? 1 : 0), 0) || 0
  const selectTab = id => { setTab(id); setParams(id === 'aptitude' ? {} : { tab: id }, { replace: true }); setNotice('') }
  const schedulePractice = event => { event.preventDefault(); const row = { id: `${Date.now()}`, ...booking, status: 'Personal practice reminder' }; const next = [row, ...bookings]; setBookings(next); localStorage.setItem(reminderStorageKey(), JSON.stringify(next)); setNotice('Practice reminder saved on this device. Your college has not booked an interviewer.'); }
  const removePractice = id => { const next = bookings.filter(row => row.id !== id); setBookings(next); localStorage.setItem(reminderStorageKey(), JSON.stringify(next)) }

  return <main className="portal-page ptr-page">
    <header className="ptr-heading"><span className="ptr-heading-icon"><FiTarget /></span><div><h1>Training &amp; Resources</h1><p>Enhance your skills and prepare for campus placements.</p></div></header>
    <nav className="ptr-tabs" aria-label="Training categories">{tabs.map(([id, label, Icon]) => <button key={id} type="button" className={tab === id ? 'is-active' : ''} onClick={() => selectTab(id)} aria-current={tab === id ? 'page' : undefined}><Icon />{label}</button>)}</nav>
    <PublishedResources />
    {tab === 'aptitude' && <section className="ptr-aptitude">
      {!quiz ? <><article className="ptr-aptitude-main"><header><span><FiMonitor /></span><div><h2>Aptitude Preparation</h2><p>Practice aptitude questions and improve your problem-solving skills.</p></div></header><div className="ptr-practice-box"><div><h3>Practice Tests</h3><ul>{topics.map(([label]) => <li key={label}><FiCheckCircle />{label}</li>)}</ul></div><div className="ptr-student-art" aria-hidden="true"><FiClock /><FiBookOpen /><FiTarget /></div><form onSubmit={event => { event.preventDefault(); startQuiz() }} className="ptr-quiz-setup"><label>Test category<select value={category} onChange={event => setCategory(event.target.value)}>{topics.map(([label]) => <option key={label}>{label}</option>)}</select></label><label>Questions<select value={count} onChange={event => setCount(event.target.value)}>{[3,5,8].map(n => <option key={n} value={n}>{Math.min(n, available.length)} questions</option>)}</select></label><label>Duration<select value={minutes} onChange={event => setMinutes(event.target.value)}><option value="5">5 minutes</option><option value="10">10 minutes</option><option value="15">15 minutes</option></select></label><button className="ptr-primary"><FiPlay /> Start Practice Test <FiArrowRight /></button></form></div></article><aside className="ptr-aptitude-side"><span className="ptr-side-icon"><FiTarget /></span><h2>Make every minute count</h2><p>Build accuracy first, then increase your speed. Review each explanation after the test.</p><div className="ptr-statline"><strong>{questions.length}</strong><span>practice questions</span></div><div className="ptr-statline"><strong>3</strong><span>skill areas</span></div></aside></> : <article className="ptr-test"><header><div><button type="button" className="ptr-back" onClick={() => { setQuiz(null); setFinished(false) }}><FiArrowLeft /> Back to preparation</button><h2>{finished ? 'Practice test results' : `${category} Practice`}</h2></div><span className={`ptr-timer ${seconds < 60 ? 'is-low' : ''}`}><FiClock />{String(Math.floor(seconds/60)).padStart(2,'0')}:{String(seconds%60).padStart(2,'0')}</span></header>{finished ? <><div className="ptr-score"><strong>{score}/{quiz.length}</strong><span>{Math.round(score / quiz.length * 100)}% score · {score === quiz.length ? 'Excellent work!' : score >= quiz.length / 2 ? 'Good progress — keep practicing.' : 'Review the explanations and try again.'}</span></div><div className="ptr-review">{quiz.map((row, index) => <article key={index} className={Number(answer[index]) === row.correct ? 'is-correct' : 'is-wrong'}><strong>{index + 1}. {row.q}</strong><p>Your answer: {answer[index] == null ? 'Not answered' : row.a[Number(answer[index])]}</p><small>Correct answer: {row.a[row.correct]} · {row.why}</small></article>)}</div><button className="ptr-primary" onClick={() => setQuiz(null)}>Finish review <FiArrowRight /></button></> : <><div className="ptr-question-nav">{quiz.map((_, i) => <button key={i} className={answer[i] != null ? 'answered' : ''} aria-label={`Question ${i+1}`} onClick={() => document.getElementById(`ptr-q-${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>{i+1}</button>)}</div>{quiz.map((row, index) => <fieldset id={`ptr-q-${index}`} className="ptr-question" key={`${index}-${row.q}`}><legend>{index+1}. {row.q}</legend>{row.a.map((option, i) => <label key={option} className={Number(answer[index]) === i ? 'selected' : ''}><input type="radio" name={`question-${index}`} checked={Number(answer[index]) === i} onChange={() => setAnswer(value => ({ ...value, [index]: i }))} />{option}</label>)}</fieldset>)}<footer><span>{Object.keys(answer).length} of {quiz.length} answered</span><button className="ptr-primary" onClick={() => setFinished(true)}>Submit Test <FiArrowRight /></button></footer></>}</article>}</section>}
    {tab === 'technical' && <section className="ptr-tech"><header className="ptr-section-intro"><div><h2>Technical Interview Preparation</h2><p>Choose a topic, set your level and work through a focused learning plan.</p></div><label>Level<select value={level} onChange={event => setLevel(event.target.value)}>{studentLevels.map(x => <option key={x}>{x}</option>)}</select></label></header><div className="ptr-topic-grid">{technicalTopics.map((name, index) => <button key={name} className={`ptr-topic ${topic === name ? 'is-selected' : ''}`} onClick={() => setTopic(name)}><span className={`ptr-topic-icon tone-${index%4}`}><FiCode /></span><strong>{name}</strong><small>{curriculum[name]?.[0] || 'Core concepts, examples and interview practice'}</small><span className="ptr-topic-link">{topic === name ? 'Learning plan open' : 'Learn more'} <FiChevronRight /></span></button>)}</div>{topic && <article className="ptr-learning"><header><div><span className="ptr-eyebrow">{level} learning path</span><h3>{topic}</h3></div><button aria-label="Close learning plan" onClick={() => setTopic('')}><FiX /></button></header><p>{curriculum[topic]?.[0] || 'Review core concepts and practice explaining your approach.'}</p><section><h4>Interview question</h4><p>{curriculum[topic]?.[1] || 'Describe a core concept and explain when you would use it.'}</p></section><section><h4>Coding practice</h4><p>{curriculum[topic]?.[2] || 'Work through a focused example and explain your solution.'}</p></section><div className="ptr-learning-note"><FiBookOpen /> Explain your approach aloud, then state its time and space complexity.</div></article>}</section>}
    {tab === 'mock' && <section className="ptr-mock"><article className="ptr-mock-intro"><span><FiUsers /></span><div><h2>Mock Interviews</h2><p>Prepare for technical, HR, coding and communication rounds with a structured practice plan.</p></div></article><div className="ptr-mock-grid">{interviewTypes.map((name, index) => <button key={name} className="ptr-mock-type" onClick={() => setBooking(value => ({ ...value, type: name }))}><span className={`ptr-mock-type-icon tone-${index%4}`}>{index === 1 ? <FiUsers /> : index === 2 ? <FiCode /> : <FiMonitor />}</span><strong>{name}</strong><small>{['Practice core technical concepts and explain your reasoning.','Structure clear, concise answers about your experience.','Solve problems while communicating your approach.','Practice clarity, confidence and active listening.','Research a role and rehearse relevant questions.'][index]}</small><span>{booking.type === name ? 'Selected' : 'Choose'} <FiArrowRight /></span></button>)}</div><div className="ptr-booking-grid"><form className="ptr-booking" onSubmit={schedulePractice}><header><div><h3>Schedule a practice session</h3><p>Create a personal reminder to practise. This does not book a college interviewer.</p></div><FiCalendar /></header><label>Interview type<select value={booking.type} onChange={event => setBooking(value => ({ ...value, type: event.target.value }))}>{interviewTypes.map(x => <option key={x}>{x}</option>)}</select></label><div className="ptr-form-row"><label>Date<input required type="date" min={dateInput()} value={booking.date} onChange={event => setBooking(value => ({ ...value, date: event.target.value }))} /></label><label>Time<input required type="time" value={booking.time} onChange={event => setBooking(value => ({ ...value, time: event.target.value }))} /></label><label>Duration<select value={booking.duration} onChange={event => setBooking(value => ({ ...value, duration: event.target.value }))}><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">60 minutes</option></select></label></div>{notice && <p className="ptr-notice" role="status">{notice}</p>}<button className="ptr-primary"><FiCalendar /> Save practice reminder</button></form><aside className="ptr-history"><h3>Practice reminders</h3>{bookings.length ? bookings.map(row => <article key={row.id}><span><FiClock /></span><div><strong>{row.type}</strong><small>{row.date} · {row.time} · {row.duration} min</small><em>{row.status}</em></div><button aria-label={`Remove reminder for ${row.type}`} onClick={() => removePractice(row.id)}><FiX /></button></article>) : <p className="ptr-empty">No practice reminders yet. Choose a session and add one to your list.</p>}</aside></div></section>}
    {tab === 'aptitude' && !quiz && <section className="ptr-feature-row" aria-label="More placement preparation"><article className="ptr-feature-tile ptr-feature-tech"><span className="ptr-feature-icon"><FiCode /></span><h2>Technical Interview Preparation</h2><p>Learn and practice technical interview questions.</p><div className="ptr-feature-art" aria-hidden="true"><FiMonitor /><i /><i /><i /></div><button type="button" onClick={() => selectTab('technical')}>Learn More <FiArrowRight /></button></article><article className="ptr-feature-tile ptr-feature-mock"><span className="ptr-feature-icon"><FiUsers /></span><h2>Mock Interviews</h2><p>Take mock interviews and get performance feedback.</p><div className="ptr-feature-people" aria-hidden="true"><FiUsers /><span>Tell me about yourself</span></div><button type="button" onClick={() => selectTab('mock')}>Schedule <FiArrowRight /></button></article></section>}
    {tab === 'aptitude' && <PublishedPaperList rows={publishedContent.papers.filter(row => row.category)} />}
    {tab === 'technical' && <PublishedPaperList rows={publishedContent.papers.filter(row => row.topic && (!topic || row.topic === topic) && row.level === level)} />}
    {tab === 'mock' && <section className="ptr-published-list"><h3>Coordinator-scheduled sessions</h3>{publishedContent.sessions.length ? publishedContent.sessions.map(row => <article key={row.id}><FiCalendar /><div><strong>{row.type}</strong><small>{row.date} · {row.time} · {row.duration} min · {row.targetBranch || 'All branches'} · {row.targetBatch || 'All batches'}</small><p>{row.mode === 'Online' ? row.link : row.venue}</p></div></article>) : <p className="ptr-empty">No coordinator sessions are scheduled for your branch or batch.</p>}</section>}
    <Banner />
  </main>
}
