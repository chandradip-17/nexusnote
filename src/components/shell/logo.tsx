/** Two notes and the thread between them, drawn as an N. */
export const Logo = ({ className = "size-6" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden>
    <path d="M5.5 18.5v-13l13 13v-13" fill="none" stroke="var(--violet)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="5.5" cy="18.5" r="2.7" fill="var(--text)" />
    <circle cx="18.5" cy="5.5" r="3.1" fill="var(--cyan)" />
  </svg>
);
