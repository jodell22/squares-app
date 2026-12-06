export function Mark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#0b0f14" />
      <rect x="1" y="1" width="30" height="30" rx="8" stroke="rgba(255,255,255,0.12)" fill="none" />
      <rect x="6" y="6" width="8" height="8" rx="2" fill="#ff5e28" />
      <rect x="16" y="6" width="8" height="8" rx="2" fill="#f4efe8" fillOpacity="0.92" />
      <rect x="6" y="16" width="8" height="8" rx="2" fill="#c81d25" />
      <rect x="16" y="16" width="8" height="8" rx="2" fill="#f4efe8" fillOpacity="0.35" />
    </svg>
  )
}
