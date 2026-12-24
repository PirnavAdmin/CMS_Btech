export default function CompactSummary({ items = [], label = 'Summary' }) {
  return (
    <div className="compact-summary" aria-label={label}>
      {items.map((item) => {
        const className = `compact-summary__item compact-summary__item--${item.tone || 'default'}${item.active ? ' is-selected' : ''}`
        const content = <><strong>{item.value ?? '0'}</strong><small>{item.label}</small></>
        return item.onClick ? (
          <button key={item.label} type="button" className={className} aria-label={`${item.label}: ${item.value ?? '0'}. Show matching records`} aria-pressed={Boolean(item.active)} onClick={item.onClick}>{content}</button>
        ) : (
          <div key={item.label} className={className}>{content}</div>
        )
      })}
    </div>
  )
}
