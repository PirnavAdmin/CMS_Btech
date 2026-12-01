import { FiAlertCircle, FiBell, FiClock, FiMessageCircle, FiMessageSquare, FiSearch, FiSend, FiUsers } from 'react-icons/fi'
import './student-messages.css'

const metrics = [
  { label: 'Total Messages', icon: FiMessageSquare },
  { label: 'Unread Messages', icon: FiBell },
  { label: 'Conversations', icon: FiUsers },
  { label: 'Last Message', icon: FiClock },
]

function MetricCard({ icon: Icon, label }) {
  return <article className="sm-metric"><span className="sm-metric-icon"><Icon aria-hidden="true" /></span><span className="sm-metric-copy"><span>{label}</span><strong aria-label={`${label} unavailable`}>—</strong><small>Unavailable</small></span></article>
}

export default function StudentMessages() {
  return <main className="portal-page sm-page">
    <header className="sm-heading"><span className="sm-heading-icon"><FiMessageCircle aria-hidden="true" /></span><div><h1>Messages</h1><p>Communicate with faculty, staff and fellow students.</p></div></header>
    <section className="sm-metrics" aria-label="Message summary">{metrics.map(metric => <MetricCard key={metric.label} {...metric} />)}</section>

    <section className="sm-workspace" aria-label="Messages">
      <aside className="sm-conversations">
        <div className="sm-conversation-heading"><div><h2>Conversations</h2><span>Messaging unavailable</span></div><button type="button" disabled title="Messaging is not configured"><FiSend aria-hidden="true" />New message</button></div>
        <label className="sm-search"><FiSearch aria-hidden="true" /><input type="search" placeholder="Search conversations" aria-label="Search conversations" disabled /></label>
        <div className="sm-list-empty"><span><FiMessageSquare aria-hidden="true" /></span><strong>No conversations to show</strong><p>Conversation history will appear here when messaging is available.</p></div>
      </aside>

      <section className="sm-chat" aria-label="Selected conversation">
        <div className="sm-chat-empty"><span><FiMessageCircle aria-hidden="true" /></span><h2>Your messages, in one place</h2><p>Select a conversation to view its history and reply.</p></div>
        <div className="sm-unavailable" role="status"><FiAlertCircle aria-hidden="true" /><p><strong>Messaging isn’t connected yet.</strong> This portal currently has no message or conversation API, so messages, recipients and message counts can’t be loaded or sent.</p></div>
        <div className="sm-composer"><textarea aria-label="Write a message" placeholder="Message composer unavailable" disabled rows="1" /><button type="button" disabled aria-label="Send message" title="Messaging is not configured"><FiSend aria-hidden="true" /></button></div>
      </section>
    </section>
  </main>
}
