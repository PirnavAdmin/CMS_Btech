import './CampusServiceUI.css'

export function CampusServiceHeader({ title, icon: Icon, metrics = [], actions, children }) {
  return <header className="campus-service-header">
    <div className="campus-service-heading">
      <span className="campus-service-heading__icon"><Icon aria-hidden="true" /></span>
      <h1>{title}</h1>
    </div>
    {actions && <div className="campus-service-heading__actions">{actions}</div>}
    {metrics.length > 0 && <dl className="campus-service-metrics" aria-label="Summary">
      {metrics.map(([label, value, MetricIcon]) => <div key={label}>
        <span className="campus-service-metrics__icon"><MetricIcon aria-hidden="true" /></span>
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>)}
    </dl>}
    {children}
  </header>
}

export function CampusServiceViews({ label, views, current, onChange }) {
  return <nav className="campus-service-views" aria-label={label}>
    {views.map(([key, title, Icon]) => <button type="button" key={key} aria-current={key === current ? 'page' : undefined} onClick={() => onChange(key)}>
      <Icon aria-hidden="true" />{title}
    </button>)}
  </nav>
}

export function CampusServiceEmpty({ icon: Icon, title, children, role = 'status' }) {
  return <div className="campus-service-empty" role={role}>
    <span className="campus-service-empty__icon"><Icon aria-hidden="true" /></span>
    <strong>{title}</strong>
    {children}
  </div>
}
