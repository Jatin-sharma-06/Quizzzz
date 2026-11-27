export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5 text-sm font-medium">
      <span>{label}</span>
      {children}
      {hint && !error && <span className="block text-xs font-normal text-muted-foreground">{hint}</span>}
      {error && (
        <span role="alert" className="block text-xs font-normal text-destructive">
          {error}
        </span>
      )}
    </label>
  );
}
