"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  Bell,
  Building2,
  ChevronDown,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  ReceiptText,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";

import { BrandMark } from "@/components/brand-mark";
import { VoiceAssistant } from "@/components/voice-assistant";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { listarEscuelas } from "@/lib/api";

const NAV_ITEMS = [
  { href: "/", label: "Resumen", icon: LayoutDashboard },
  { href: "/escuelas", label: "Escuelas", icon: Building2 },
  { href: "/cobranza", label: "Cobranza", icon: ReceiptText },
  { href: "/qr", label: "Códigos QR", icon: QrCode },
  { href: "/alumnos", label: "Alumnos", icon: Users },
  { href: "/conciliacion", label: "Conciliación", icon: Scale },
  { href: "/auditoria", label: "Auditoría", icon: ShieldCheck },
  { href: "/alumnos/importar", label: "Importar alumnos", icon: FileText },
] as const;

function currentLabel(pathname: string): string {
  const item = NAV_ITEMS.find((navItem) =>
    navItem.href === "/"
      ? pathname === "/"
      : pathname === navItem.href || pathname.startsWith(`${navItem.href}/`),
  );
  return item?.label ?? "Resumen";
}

function Sidebar({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [escuelas, setEscuelas] = useState<Array<{
    id: string;
    nombre: string;
    activa: boolean;
  }>>([]);
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(() => {
    const id = searchParams.get("schoolId");
    return id || null;
  });
  const [schoolsLoading, setSchoolsLoading] = useState(true);
  const isInitial = useRef(true);

  useEffect(() => {
    let mounted = true;
    listarEscuelas()
      .then((datos) => {
        if (!mounted) return;
        setEscuelas(datos);
        if (datos.length > 0 && !selectedSchoolId) {
          setSelectedSchoolId(datos[0].id);
        }
        setSchoolsLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        setSchoolsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (isInitial.current) {
      isInitial.current = false;
      return;
    }
    if (selectedSchoolId) {
      // Navegar a la misma página con el nuevo schoolId, preservando otros query params
      const params = new URLSearchParams(searchParams.toString());
      params.set("schoolId", selectedSchoolId);
      router.push(`${pathname}?${params.toString()}`, { scroll: false });

      window.dispatchEvent(
        new CustomEvent("payflow:school-changed", {
          detail: { schoolId: selectedSchoolId },
        }),
      );
    }
  }, [selectedSchoolId, pathname, router, searchParams]);

  useEffect(() => {
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <>
      <div
        aria-hidden
        data-print-hide
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-40 bg-ink/50 backdrop-blur-sm transition-opacity lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <aside
        data-print-hide
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[276px] flex-col text-foreground transition-transform duration-300 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 border-r border-border",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-5">
          <BrandMark />
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-surface hover:text-foreground lg:hidden"
          >
            <X className="size-4" />
            <span className="sr-only">Cerrar menú</span>
          </button>
        </div>

        <div className="px-3 pt-4">
          <div className="space-y-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              Escuela activa
            </p>
            {schoolsLoading ? (
              <div className="h-10 w-full rounded-md border border-border-strong bg-surface/50 px-3 py-2 animate-pulse" />
            ) : escuelas.length === 0 ? (
              <div className="h-10 w-full rounded-md border border-border-strong bg-surface/50 px-3 py-2 text-xs text-muted-foreground flex items-center">
                Sin escuelas registradas
              </div>
            ) : (
              <select
                value={selectedSchoolId ?? ""}
                onChange={(e) => setSelectedSchoolId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm shadow-sm transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
              >
                {escuelas.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nombre} {e.activa ? "" : " (inactiva)"}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5">
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Operación
          </p>
          <ul className="space-y-1">
            {NAV_ITEMS.map((item, index) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              // Construir href con schoolId si hay escuela seleccionada
              const navHref = selectedSchoolId
                ? `${item.href}?schoolId=${selectedSchoolId}`
                : item.href;
              return (
                <li key={item.href}>
                  <div className="">
                    <Link
                      href={navHref}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "block",
                        active
                          ? "bg-primary/30 text-primary border border-primary/40 shadow-[0_0_20px_rgba(134,160,255,0.3)]"
                          : "",
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary transition-opacity",
                          active ? "opacity-100" : "opacity-0",
                        )}
                      />
                      <Icon className="size-4 shrink-0 text-muted-foreground" />
                      <span className={active ? "text-primary font-semibold" : "inherit"}>
                        {item.label}
                      </span>
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-7 rounded-lg border border-border bg-surface p-4">
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
              <Sparkles className="size-3.5" />
              Corte de noviembre
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              8 solicitudes activas. 2 pagos esperan conciliación.
            </p>
            <Button
              asChild
              size="sm"
              variant="accent"
              className="mt-3 w-full justify-between"
            >
              <Link href="/conciliacion">
                Revisar corte
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
          </div>
        </nav>

        <div className="border-t border-border p-3">
          <div className="flex items-center gap-3 rounded-lg px-2 py-2">
            <div className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 font-mono text-xs font-bold text-primary">
              AL
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">
                Ana Lozano
              </p>
              <p className="truncate text-xs text-muted-foreground">
                Administración escolar
              </p>
            </div>
            <button
              type="button"
              className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
            >
              <LogOut className="size-4" />
              <span className="sr-only">Cerrar sesión</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

function Topbar({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const label = currentLabel(pathname);

  return (
    <header data-print-hide className="sticky top-0 z-30 border-b border-border/80 bg-background/85 backdrop-blur-md">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onMenu}
          className="grid size-9 place-items-center rounded-md border border-border bg-surface text-muted-foreground transition-colors hover:text-foreground lg:hidden"
        >
          <Menu className="size-4" />
          <span className="sr-only">Abrir menú</span>
        </button>

        <div className="hidden items-center gap-2 text-sm sm:flex">
          <span className="text-muted-foreground">Operación</span>
          <span className="text-border-strong">/</span>
          <span className="font-medium text-foreground">{label}</span>
        </div>

        <form
          data-print-hide
          action="/alumnos"
          className="relative ml-auto hidden w-full max-w-[280px] md:block"
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            placeholder="Buscar alumno o referencia"
            className="h-9 border-border bg-surface/80 pl-9 text-xs"
          />
          <span className="sr-only">Buscar</span>
        </form>

        <VoiceAssistant />

        <button
          type="button"
          className="relative ml-auto grid size-9 shrink-0 place-items-center rounded-md border border-border bg-surface text-muted-foreground transition-colors hover:text-foreground md:ml-0"
        >
          <Bell className="size-4" />
          <span className="absolute right-2 top-2 size-1.5 rounded-full bg-danger ring-2 ring-surface" />
          <span className="sr-only">Notificaciones</span>
        </button>

        <div className="hidden h-6 w-px bg-border sm:block" />

        <div className="hidden items-center gap-2 sm:flex">
          <div className="grid size-8 place-items-center rounded-full bg-primary/10 font-mono text-[10px] font-bold text-primary">
            AL
          </div>
          <div className="leading-tight">
            <p className="text-xs font-semibold">Ana Lozano</p>
            <p className="text-[10px] text-muted-foreground">Administración</p>
          </div>
        </div>
      </div>
    </header>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[276px_minmax(0,1fr)]">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="min-w-0">
        <Topbar onMenu={() => setSidebarOpen(true)} />
        <main data-print-root className="mx-auto w-full max-w-[1480px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
