// The one header every dashboard page starts with: an icon tile, the title, one line of help and the page's actions.
// Keeps titles, sizes and spacing the same everywhere.
export default function PageHeader({ icon: Icon, title, description, actions, children }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-start gap-3 min-w-0">
        {Icon && (
          <div className="h-10 w-10 shrink-0 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-base-content">{title}</h1>
          {description && <p className="mt-0.5 text-sm text-base-content/65 max-w-2xl">{description}</p>}
          {children}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
