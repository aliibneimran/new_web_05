"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Boxes,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  CreditCard,
  ExternalLink,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Package,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Tags,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";

import { signOut } from "@/lib/auth/actions";
import { Logo } from "@/components/shared/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/* ─────────────────────────── navigation config ─────────────────────────── */

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** RBAC permission key required to see the item (hidden when missing) */
  permission?: string;
  /** module lands in a later phase — rendered disabled with a phase badge */
  soon?: string;
  /** substring match on pathname for nested routes */
  match?: string;
}

interface NavSection {
  title: string | null;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: null,
    items: [{ href: "/admin", label: "ড্যাশবোর্ড", icon: LayoutDashboard }],
  },
  {
    title: "ক্যাটালগ ও স্টক",
    items: [
      { href: "/admin/products", label: "পণ্য", icon: Package, permission: "products.read", match: "/admin/products" },
      { href: "/admin/categories", label: "ক্যাটাগরি", icon: FolderTree, permission: "products.read" },
      { href: "/admin/brands", label: "ব্র্যান্ড", icon: Tags, permission: "products.read" },
      { href: "/admin/attributes", label: "অ্যাট্রিবিউট", icon: SlidersHorizontal, permission: "products.read" },
      { href: "/admin/inventory", label: "ইনভেন্টরি", icon: Boxes, permission: "inventory.read" },
    ],
  },
  {
    title: "অর্ডার ও কাস্টমার",
    items: [
      { href: "/admin/orders", label: "অর্ডার ম্যানেজমেন্ট", icon: ClipboardList, permission: "orders.read", match: "/admin/orders" },
      { href: "/admin/pos", label: "পিওএস (POS)", icon: Store, permission: "pos.access" },
      { href: "/admin/customers", label: "কাস্টমার", icon: Users, permission: "customers.read", match: "/admin/customers" },
    ],
  },
  {
    title: "মার্কেটিং ও সেটিংস",
    items: [
      { href: "/admin/marketing", label: "মার্কেটিং ইঞ্জিন", icon: Megaphone, permission: "marketing.read" },
      { href: "/admin/couriers", label: "কুরিয়ার", icon: Truck, permission: "couriers.manage", match: "/admin/couriers" },
      { href: "/admin/payments", label: "পেমেন্ট মেথড", icon: CreditCard, permission: "payments.manage" },
      { href: "/admin/reports", label: "রিপোর্ট", icon: BarChart3, permission: "reports.view" },
      { href: "/admin/settings", label: "সেটিংস", icon: Settings, permission: "settings.manage" },
      { href: "/admin/users", label: "স্টাফ ও রোল", icon: ShieldCheck, permission: "users.manage" },
    ],
  },
];

/** Header title lookup by active nav match (fallback: generic). */
function currentPageTitle(pathname: string): string {
  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      const target = item.match ?? item.href;
      if (target !== "#" && (pathname === target || pathname.startsWith(`${target}/`))) {
        return item.label;
      }
    }
  }
  return "অ্যাডমিন প্যানেল";
}

/* ─────────────────────────────── sidebar nav ────────────────────────────── */

interface SidebarNavProps {
  permissions: string[];
  collapsed: boolean;
  pathname: string;
  onNavigate?: () => void;
}

function SidebarNav({ permissions, collapsed, pathname, onNavigate }: SidebarNavProps) {
  const visibleSections = useMemo(
    () =>
      NAV_SECTIONS.map((section) => ({
        ...section,
        items: section.items.filter(
          (item) => !item.permission || permissions.includes(item.permission)
        ),
      })).filter((section) => section.items.length > 0),
    [permissions]
  );

  const isActive = (item: NavItem) => {
    const target = item.match ?? item.href;
    if (target === "#") return false;
    return pathname === target || pathname.startsWith(`${target}/`);
  };

  return (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4 scrollbar-thin">
      {visibleSections.map((section, si) => (
        <div key={section.title ?? si}>
          {section.title && !collapsed && (
            <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-cream-300/60">
              {section.title}
            </p>
          )}
          {section.title && collapsed && <div className="mb-2 mx-3 border-t border-sidebar-border" />}
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const active = isActive(item);
              const inner = (
                <>
                  <item.icon
                    className={cn(
                      "h-[18px] w-[18px] shrink-0",
                      active ? "text-gold-300" : "text-cream-300/80 group-hover:text-cream-100"
                    )}
                  />
                  {!collapsed && (
                    <span className="flex-1 truncate text-[13.5px]">{item.label}</span>
                  )}
                  {!collapsed && item.soon && (
                    <Badge
                      variant="outline"
                      className="border-sidebar-border bg-sidebar-accent px-1.5 py-0 text-[10px] font-medium text-cream-300/70"
                    >
                      {item.soon}
                    </Badge>
                  )}
                </>
              );

              if (item.soon) {
                return (
                  <li key={item.label}>
                    <span
                      title={`${item.label} — ${item.soon} এ আসছে`}
                      aria-disabled
                      className={cn(
                        "group flex cursor-not-allowed items-center gap-2.5 rounded-lg px-2.5 py-2 opacity-45",
                        collapsed && "justify-center px-0"
                      )}
                    >
                      {inner}
                    </span>
                  </li>
                );
              }

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-cream-100 transition-colors hover:bg-sidebar-accent",
                      active &&
                        "bg-sidebar-accent font-semibold text-cream-50 shadow-[inset_2px_0_0_0_var(--sidebar-primary)]",
                      collapsed && "justify-center px-0"
                    )}
                  >
                    {inner}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/* ─────────────────────────────── admin shell ─────────────────────────────── */

export interface AdminShellProps {
  staffName: string;
  staffRoleBn: string | null;
  staffRole: string;
  permissions: string[];
  children: React.ReactNode;
}

export function AdminShell({ staffName, staffRoleBn, staffRole, permissions, children }: AdminShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  // Persisted desktop collapse preference (icon rail ↔ full sidebar)
  useEffect(() => {
    setCollapsed(window.localStorage.getItem("kb.admin.sidebarCollapsed") === "1");
    setIsMounted(true);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      window.localStorage.setItem("kb.admin.sidebarCollapsed", prev ? "0" : "1");
      return !prev;
    });
  };

  const pageTitle = currentPageTitle(pathname);

  return (
    <div className="min-h-screen bg-cream-50">
      {/* ── Desktop sidebar ── */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden flex-col bg-forest-deep lg:flex",
          isMounted ? (collapsed ? "w-[4.25rem]" : "w-64") : "w-64",
          "transition-[width] duration-300 ease-in-out"
        )}
      >
        <div className={cn("flex h-16 items-center border-b border-sidebar-border px-4", collapsed && "justify-center px-0")}>
          {collapsed ? (
            <Logo variant="light" size="sm" showEnglish={false} />
          ) : (
            <Logo variant="light" size="sm" />
          )}
        </div>

        <SidebarNav permissions={permissions} collapsed={collapsed} pathname={pathname} />

        <div className="border-t border-sidebar-border p-3">
          <button
            type="button"
            onClick={toggleCollapsed}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-cream-300 transition-colors hover:bg-sidebar-accent hover:text-cream-50",
              collapsed && "justify-center px-0"
            )}
          >
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            {!collapsed && <span>সাইডবার ছোট করুন</span>}
          </button>
        </div>
      </aside>

      {/* ── Content column ── */}
      <div
        className={cn(
          "flex min-h-screen flex-col transition-[padding] duration-300 ease-in-out",
          isMounted ? (collapsed ? "lg:pl-[4.25rem]" : "lg:pl-64") : "lg:pl-64"
        )}
      >
        {/* Header */}
        <header className="sticky top-0 z-30 border-b border-cream-200 bg-cream-50/85 backdrop-blur-md">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            {/* Mobile menu */}
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" size="icon" className="lg:hidden" aria-label="মেনু খুলুন">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 border-sidebar-border bg-forest-deep p-0 [&>button]:text-cream-100">
                <SheetHeader className="h-16 justify-center border-b border-sidebar-border px-4">
                  <SheetTitle className="text-left">
                    <Logo variant="light" size="sm" />
                  </SheetTitle>
                </SheetHeader>
                <SidebarNav
                  permissions={permissions}
                  collapsed={false}
                  pathname={pathname}
                  onNavigate={() => setMobileOpen(false)}
                />
                <div className="border-t border-sidebar-border px-4 py-3">
                  <p className="text-sm font-semibold text-cream-50">{staffName}</p>
                  <p className="text-xs text-cream-300">{staffRoleBn ?? staffRole}</p>
                </div>
              </SheetContent>
            </Sheet>

            <h1 className="truncate text-base font-bold sm:text-lg">{pageTitle}</h1>

            <div className="ml-auto flex items-center gap-2 sm:gap-3">
              <Button variant="ghost" size="sm" asChild className="hidden text-forest-700 hover:bg-forest-100 sm:inline-flex">
                <Link href="/" target="_blank" rel="noopener">
                  <ExternalLink className="h-4 w-4" />
                  স্টোর ভিউ
                </Link>
              </Button>

              <div className="hidden items-center gap-2.5 rounded-full border border-cream-200 bg-card py-1.5 pl-2 pr-4 sm:flex">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-forest-700 text-sm font-bold text-cream-50">
                  {staffName.trim().charAt(0) || "A"}
                </span>
                <span className="leading-tight">
                  <span className="block text-[13px] font-semibold">{staffName}</span>
                  <span className="block text-[11px] text-muted-foreground">{staffRoleBn ?? staffRole}</span>
                </span>
              </div>

              <form action={signOut}>
                <Button
                  type="submit"
                  variant="outline"
                  size="icon"
                  title="লগআউট"
                  className="border-terracotta-200 text-terracotta-700 hover:bg-terracotta-100 hover:text-terracotta-800"
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              </form>
            </div>
          </div>
        </header>

        {/* Page body */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

/** Small collapsible section header used inside long admin forms. */
export function FormSection({
  title,
  icon: Icon,
  children,
  defaultOpen = true,
}: {
  title: string;
  icon?: LucideIcon;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-cream-200 bg-card">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 px-4 py-3 text-left"
      >
        {Icon && <Icon className="h-4 w-4 text-forest-600" />}
        <span className="flex-1 text-sm font-semibold">{title}</span>
        <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="border-t border-cream-100 px-4 py-4">{children}</div>}
    </div>
  );
}
