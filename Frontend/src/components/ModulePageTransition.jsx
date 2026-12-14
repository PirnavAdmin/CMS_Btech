import './ModulePageTransition.css'

export default function ModulePageTransition({ children, routeKey }) {
  return <div key={routeKey} className="module-page-transition">{children}</div>
}
