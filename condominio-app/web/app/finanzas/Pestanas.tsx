import Link from "next/link";

const P = [
  { href: "/finanzas", txt: "Resumen" },
  { href: "/finanzas/cargos", txt: "Cuotas y cargos", admin: true },
  { href: "/finanzas/egresos", txt: "Gastos" },
  { href: "/finanzas/ajustes", txt: "Ajustes", admin: true },
];

export function Pestanas({ actual, admin }: { actual: string; admin: boolean }) {
  return (
    <nav className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1" aria-label="Finanzas">
      {P.filter((p) => admin || !p.admin).map((p) => (
        <Link key={p.href} href={p.href} aria-current={p.href === actual ? "page" : undefined}
          className={`btn shrink-0 ${p.href === actual ? "btn-primary" : "btn-secondary"}`}>{p.txt}</Link>
      ))}
    </nav>
  );
}
