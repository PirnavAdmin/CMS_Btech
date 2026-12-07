import { FiAlertCircle, FiBell, FiClock, FiMessageCircle, FiMessageSquare, FiSearch, FiSend, FiUsers } from 'react-icons/fi'
import { useLanguage } from '../../context/LanguageContext.jsx'
import './student-messages.css'

const metrics = [
  { label: 'Total Messages', icon: FiMessageSquare },
  { label: 'Unread Messages', icon: FiBell },
  { label: 'Conversations', icon: FiUsers },
  { label: 'Last Message', icon: FiClock },
]

function MetricCard({ icon: Icon, label, t }) {
  const translatedLabel = t(label)
  return <article className="sm-metric"><span className="sm-metric-icon"><Icon aria-hidden="true" /></span><span className="sm-metric-copy"><span>{translatedLabel}</span><strong aria-label={`${translatedLabel} ${t('Unavailable').toLowerCase()}`}>—</strong><small>{t('Unavailable')}</small></span></article>
}

export default function StudentMessages() {
  const { t } = useLanguage()
  return <main className="portal-page sm-page">
    <header className="sm-heading"><span className="sm-heading-icon"><FiMessageCircle aria-hidden="true" /></span><div><h1>{t('Messages')}</h1><p>{t('Communicate with faculty, staff and fellow students.')}</p></div></header>
    <section className="sm-metrics" aria-label={t('Message summary')}>{metrics.map(metric => <MetricCard key={metric.label} {...metric} t={t} />)}</section>

    <section className="sm-workspace" aria-label={t('Messages')}>
      <aside className="sm-conversations" aria-label={t('Conversations')}>
        <div className="sm-conversation-heading"><div><h2>{t('Conversations')}</h2><span>{t('Messaging unavailable')}</span></div><button type="button" disabled title={t('Messaging is not configured')}><FiSend aria-hidden="true" />{t('New message')}</button></div>
        <label className="sm-search"><FiSearch aria-hidden="true" /><input type="search" placeholder={t('Search conversations')} aria-label={t('Search conversations')} disabled /></label>
        <div className="sm-list-empty"><span><FiMessageSquare aria-hidden="true" /></span><strong>{t('No conversations to show')}</strong><p>{t('Conversation history will appear here when messaging is available.')}</p></div>
      </aside>

      <section className="sm-chat" aria-label={t('Selected conversation')}>
        <div className="sm-chat-empty"><span><FiMessageCircle aria-hidden="true" /></span><h2>{t('Your messages, in one place')}</h2><p>{t('Select a conversation to view its history and reply.')}</p></div>
        <div className="sm-unavailable" role="status"><FiAlertCircle aria-hidden="true" /><p><strong>{t('Messaging isn’t connected yet.')}</strong> {t('This portal currently has no message or conversation API, so messages, recipients and message counts can’t be loaded or sent.')}</p></div>
        <div className="sm-composer"><textarea aria-label={t('Write a message')} placeholder={t('Message composer unavailable')} disabled rows="1" /><button type="button" disabled aria-label={t('Send message')} title={t('Messaging is not configured')}><FiSend aria-hidden="true" /></button></div>
      </section>
    </section>
  </main>
}
