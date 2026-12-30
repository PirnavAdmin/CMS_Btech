export default function PdfBrandingHeader({ children, title = '' }) {
  return <div className="pdf-branding-header"><strong>{title}</strong>{children}</div>
}
