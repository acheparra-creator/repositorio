// Emblema provisional (el mismo ícono de la app). Al recibir el logo oficial,
// se guarda en public/ y se cambia solo aquí.
export function Logo() {
  return (
    <span className="flex items-center gap-3">
      <svg viewBox="0 0 64 64" aria-hidden className="size-14 shrink-0">
        <rect width="64" height="64" rx="14" className="fill-accent" />
        <path d="M32 11 9 30h6v21h34V30h6z" className="fill-on-accent" />
        <path d="M32 25l9 3.4v6.6c0 5.6-3.8 9.6-9 11-5.2-1.4-9-5.4-9-11v-6.6z" className="fill-accent" />
        <path d="m27.8 35.2 3 3 5.6-5.6" fill="none" className="stroke-on-accent" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="text-[24px] font-bold leading-[1.15] text-accent">Cumbres<br />del Chivato</span>
    </span>
  );
}
