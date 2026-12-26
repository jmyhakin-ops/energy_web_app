"use client"

import React, { useState, useEffect, useMemo, useRef } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  Fuel,
  Building2,
  Users,
  Clock,
  BarChart3,
  Wallet,
  Settings,
  LogOut,
  Menu,
  X,
  Smartphone,
  Bell,
  Search,
  TrendingUp,
  UserCog,
  Shield,
  Droplet,
  DollarSign,
  Package,
  Truck,
  Calculator,
  Banknote,
  CreditCard,
  Receipt,
  FileText,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Link2Off,
  GaugeCircle,
  HandCoins,
  Gauge,
  ShieldAlert,
  Maximize2,
  Minimize2,
  Plus,
  User,
  Key,
  LayoutDashboard,
  Zap,
  Flame,
  Database,
  Landmark,
  Coins,
  UserMinus,
  Lock,
} from "lucide-react"
import { toast } from "@/components/ui/toast"
import { applySupabaseSessionJwt, supabase, isSupabaseConfigured } from "@/lib/supabase"
import { canAccessSettings } from "@/lib/permissions"
import { triggerAppLockScreen } from "@/components/SessionTimeout"
import { PosBottomTaskbar } from "./pos-bottom-taskbar"
import { AlphaEnergyBrandIcon } from "@/components/ui/alpha-energy-icon"

interface NavItem {
  label: string
  icon: React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>
  href: string
  keywords?: string
}

interface NavGroup {
  label: string
  name: string
  icon?: React.ComponentType<{ size?: number; className?: string }>
  collapsible: boolean
  items: NavItem[]
}

const MENU_GROUPS: NavGroup[] = [
  {
    label: "",
    name: "main",
    collapsible: false,
    items: [
      { label: "Dashboard", icon: LayoutDashboard, href: "/dashboard", keywords: "overview home kpis analytics" },
    ],
  },
  {
    label: "Stations & Forecourt",
    name: "forecourt",
    icon: Building2,
    collapsible: true,
    items: [
      { label: "Stations", icon: Building2, href: "/dashboard/stations", keywords: "branches sites" },
      { label: "Station & Pumps", icon: GaugeCircle, href: "/dashboard/station-pumps", keywords: "forecourt assignment" },
      { label: "Pumps", icon: Fuel, href: "/dashboard/pumps", keywords: "nozzles dispensers" },
      { label: "Underground Tanks", icon: Database, href: "/dashboard/tanks", keywords: "tanks underground pms ago linking" },
      { label: "Fuel Types", icon: Droplet, href: "/dashboard/fuel-types", keywords: "petrol diesel super kerosene" },
      { label: "Prices", icon: DollarSign, href: "/dashboard/prices", keywords: "pricing rates per liter" },
    ],
  },
  {
    label: "Operations & Stock",
    name: "operations",
    icon: Clock,
    collapsible: true,
    items: [
      { label: "Shifts", icon: Clock, href: "/dashboard/shifts", keywords: "day night active shift" },
      { label: "Shift History", icon: Clock, href: "/dashboard/shift-history", keywords: "closed shifts logs" },
      { label: "Cash Drops", icon: Coins, href: "/dashboard/cash-drops", keywords: "safe drop attendant mid shift cash handover" },
      { label: "Attendants", icon: Users, href: "/dashboard/attendants", keywords: "staff operators" },
      { label: "Refills", icon: Truck, href: "/dashboard/refills", keywords: "deliveries tanker stock" },
      { label: "Suppliers", icon: Building2, href: "/dashboard/suppliers", keywords: "fuel omc vendors payables balances" },
      { label: "Dip Readings", icon: Gauge, href: "/dashboard/dip-readings", keywords: "tank dipstick measurement" },
      { label: "Stock Tracking", icon: ShieldAlert, href: "/dashboard/stock-tracking", keywords: "variance reconciliation" },
    ],
  },
  {
    label: "Sales & M-Pesa",
    name: "sales",
    icon: Smartphone,
    collapsible: true,
    items: [
      { label: "Sales", icon: Wallet, href: "/dashboard/sales", keywords: "pos transactions receipts" },
      { label: "Credit Customers", icon: Building2, href: "/dashboard/credit-customers", keywords: "fleet corporate debt" },
      { label: "Credit Sales", icon: HandCoins, href: "/dashboard/credit-sales", keywords: "invoices credit" },
      { label: "Lubricants", icon: Package, href: "/dashboard/lubricants", keywords: "oil accessories inventory" },
      { label: "Gases", icon: Flame, href: "/dashboard/gases", keywords: "lpg cooking gas cylinders 6kg 13kg" },
      { label: "M-Pesa", icon: Smartphone, href: "/dashboard/mpesa", keywords: "stk push mobile money" },
      { label: "C2B Payments", icon: Link2Off, href: "/dashboard/c2b-payments", keywords: "paybill till unlinked" },
      { label: "M-Pesa Report", icon: TrendingUp, href: "/dashboard/mpesa-report", keywords: "mpesa summary" },
      { label: "M-Pesa Statement", icon: FileText, href: "/dashboard/mpesa-statement", keywords: "mpesa book ledger" },
    ],
  },
  {
    label: "Finance & Payroll",
    name: "finance",
    icon: Calculator,
    collapsible: true,
    items: [
      { label: "Payroll", icon: Banknote, href: "/dashboard/payroll", keywords: "salaries nhif nssf paye" },
      { label: "Employee Shorts", icon: UserMinus, href: "/dashboard/shorts", keywords: "shortages payroll deduct staff" },
      { label: "Advances", icon: CreditCard, href: "/dashboard/advances", keywords: "salary advances loans" },
      { label: "Expenses", icon: Receipt, href: "/dashboard/expenses", keywords: "costs bills" },
      { label: "Vouchers", icon: FileText, href: "/dashboard/vouchers", keywords: "payment approvals" },
      { label: "Supplier Payments", icon: HandCoins, href: "/dashboard/supplier-payments", keywords: "refill cheques withholding tax wht invoices payable" },
      { label: "Accounting", icon: Calculator, href: "/dashboard/accounting", keywords: "double entry profit loss" },
      { label: "Office Banking", icon: Landmark, href: "/dashboard/banking", keywords: "bank deposit statement reconciliation debtors" },
      { label: "Reconciliation 360", icon: ShieldAlert, href: "/dashboard/reconciliation", keywords: "super reconciliation audit stock c2b cash bank" },
      { label: "Directors Report", icon: FileText, href: "/dashboard/directors-report", keywords: "directors brief thermal 80mm 58mm datewise shiftwise nozzle dips" },
      { label: "Reports", icon: BarChart3, href: "/dashboard/reports", keywords: "exports excel pdf" },
    ],
  },
  {
    label: "Administration",
    name: "admin",
    icon: Shield,
    collapsible: true,
    items: [
      { label: "Users", icon: UserCog, href: "/dashboard/users", keywords: "accounts login passwords" },
      { label: "Roles", icon: Shield, href: "/dashboard/roles", keywords: "permissions access control" },
      { label: "Security Fortress", icon: ShieldAlert, href: "/dashboard/security", keywords: "firewall anti fake mpesa database lock quarantine threats" },
      { label: "Database Backup", icon: Database, href: "/dashboard/backup", keywords: "backup compress zip gz sql archive restore" },
      { label: "Settings", icon: Settings, href: "/dashboard/settings", keywords: "configuration" },
    ],
  },
]

interface StoredUser {
  id?: number
  fullName?: string
  full_name?: string
  username?: string
  roleName?: string
  roleId?: number
  mobile?: string
}

const ROLE_MAP: Record<number, string> = {
  1: "Admin",
  2: "Pump Attendant",
  3: "Manager",
  4: "Supervisor",
  5: "Super Admin",
  6: "Director",
}

/**
 * Executive Aurora Layout with Deep Royal Navy Sidebar, Pearl-White Aurora Navbar,
 * Quick-Action launcher, and Ctrl+K Command Palette.
 */
export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()

  const [user, setUser] = useState<StoredUser | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    forecourt: true,
    operations: true,
    sales: true,
    finance: false,
    admin: false,
  })
  const [showNewActionMenu, setShowNewActionMenu] = useState(false)
  const [showUserMenu, setShowUserMenu] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [paletteQuery, setPaletteQuery] = useState("")
  const [pageLoading, setPageLoading] = useState(false)

  const prevPathRef = useRef(pathname)
  const navDropdownRef = useRef<HTMLDivElement | null>(null)

  // Hydrate user profile and persisted sidebar preference
  useEffect(() => {
    const getLoginRedirectUrl = () => {
      try {
        const full = `${window.location.pathname}${window.location.search || ""}`
        if (full.startsWith("/dashboard")) {
          return `/login?next=${encodeURIComponent(full)}`
        }
      } catch {}
      return "/login"
    }

    const hydrateTimer = setTimeout(() => {
      try {
        if (localStorage.getItem("energy_sidebar_collapsed") === "1") {
          setSidebarCollapsed(true)
        }
        const raw = localStorage.getItem("currentUser") || localStorage.getItem("user_session")
        if (raw) {
          const parsed: StoredUser = JSON.parse(raw)
          if (!parsed.roleName && parsed.roleId) {
            parsed.roleName = ROLE_MAP[parsed.roleId] || "User"
          }
          setUser(parsed)
        } else {
          router.replace(getLoginRedirectUrl())
        }
      } catch (e) {
        console.error("Failed to load user/sidebar state:", e)
        router.replace(getLoginRedirectUrl())
      }
    }, 0)

    // Verify HttpOnly server session cookie on mount and sync authoritative role/username
    fetch("/api/session", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          applySupabaseSessionJwt(null)
          try {
            localStorage.removeItem("currentUser")
            localStorage.removeItem("user_session")
          } catch {}
          router.replace(getLoginRedirectUrl())
          return
        }
        if (res.ok) {
          const data = await res.json().catch(() => null)
          if (data?.authenticated && data?.user) {
            applySupabaseSessionJwt(data.supabaseJwt, data.user.schema)
            setUser((prev) => ({
              ...(prev || {}),
              id: data.user.id ?? prev?.id,
              username: data.user.username ?? prev?.username,
              roleId: data.user.roleId ?? prev?.roleId,
              roleName: data.user.roleName || ROLE_MAP[data.user.roleId] || prev?.roleName,
            }))
          }
        }
      })
      .catch(() => {})

    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement))
    const onDocClick = (e: MouseEvent) => {
      if (navDropdownRef.current && !navDropdownRef.current.contains(e.target as Node)) {
        setShowNewActionMenu(false)
        setShowUserMenu(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setPaletteOpen((v) => !v)
      } else if (e.key === "Escape") {
        setPaletteOpen(false)
        setShowNewActionMenu(false)
        setShowUserMenu(false)
      }
    }

    document.addEventListener("fullscreenchange", onFs)
    document.addEventListener("mousedown", onDocClick)
    window.addEventListener("keydown", onKey)
    return () => {
      clearTimeout(hydrateTimer)
      document.removeEventListener("fullscreenchange", onFs)
      document.removeEventListener("mousedown", onDocClick)
      window.removeEventListener("keydown", onKey)
    }
  }, [router])

  const isActive = (href: string) => {
    if (href === "/dashboard") return pathname === "/dashboard"
    return pathname === href || pathname.startsWith(href + "/")
  }

  // Enforce mid-session lockout if Admin disables user account in Web or Android APK
  useEffect(() => {
    const uid = user?.id
    if (!uid || !isSupabaseConfigured() || !supabase) return

    let cancelled = false
    const verifyActiveAccess = async () => {
      try {
        if (!supabase) return
        const { data, error } = await supabase
          .from("users_new")
          .select("is_active")
          .eq("user_id", uid)
          .limit(1)
          .single()
        if (cancelled || error || !data) return
        if (data.is_active === false) {
          try {
            localStorage.removeItem("currentUser")
            localStorage.removeItem("user_session")
          } catch {}
          toast.error("Access Locked", "Your account was locked by a Manager/Admin.")
          const full =
            typeof window !== "undefined" ? `${window.location.pathname}${window.location.search || ""}` : pathname
          router.push(full.startsWith("/dashboard") ? `/login?next=${encodeURIComponent(full)}` : "/login")
        }
      } catch {}
    }

    verifyActiveAccess()
    const timer = setInterval(verifyActiveAccess, 25000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [user?.id, pathname, router])

  // Ensure the group containing the active route is expanded
  useEffect(() => {
    const syncTimer = setTimeout(() => {
      setExpandedGroups((prev) => {
        const next = { ...prev }
        let changed = false
        MENU_GROUPS.forEach((g) => {
          const hit = g.items.some((it) =>
            it.href === "/dashboard" ? pathname === "/dashboard" : pathname === it.href || pathname.startsWith(it.href + "/")
          )
          if (hit && !next[g.name]) {
            next[g.name] = true
            changed = true
          }
        })
        return changed ? next : prev
      })
    }, 0)
    return () => clearTimeout(syncTimer)
  }, [pathname])

  // Subtle top Aurora bar feedback on route switches
  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname
      const tStart = setTimeout(() => setPageLoading(true), 0)
      const tEnd = setTimeout(() => setPageLoading(false), 550)
      return () => {
        clearTimeout(tStart)
        clearTimeout(tEnd)
      }
    }
  }, [pathname])

  const toggleCollapsed = (next?: boolean) => {
    const val = typeof next === "boolean" ? next : !sidebarCollapsed
    setSidebarCollapsed(val)
    try {
      localStorage.setItem("energy_sidebar_collapsed", val ? "1" : "0")
    } catch {}
  }

  const toggleGroup = (groupName: string) => {
    if (sidebarCollapsed) {
      toggleCollapsed(false)
      setExpandedGroups((prev) => ({ ...prev, [groupName]: true }))
    } else {
      setExpandedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }))
    }
  }

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
      else await document.exitFullscreen()
    } catch {}
  }

  const handleLogout = async () => {
    try {
      await fetch("/api/logout", { method: "POST" })
    } catch {}
    applySupabaseSessionJwt(null)
    try {
      localStorage.removeItem("currentUser")
      localStorage.removeItem("user_session")
      localStorage.removeItem("alpha_last_dashboard_path")
    } catch {}
    toast.success("Signed out", "See you next time!")
    router.push("/login")
  }

  const canOpenSettings = useMemo(
    () => canAccessSettings(user?.roleName, user?.roleId, user?.username),
    [user?.roleName, user?.roleId, user?.username]
  )

  const visibleMenuGroups = useMemo(
    () =>
      MENU_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => item.href !== "/dashboard/settings" || canOpenSettings),
      })).filter((group) => group.items.length > 0),
    [canOpenSettings]
  )

  const allItems = useMemo(() => visibleMenuGroups.flatMap((g) => g.items), [visibleMenuGroups])
  const paletteItems = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase()
    if (!q) return allItems
    return allItems.filter(
      (i) => i.label.toLowerCase().includes(q) || (i.keywords && i.keywords.toLowerCase().includes(q))
    )
  }, [allItems, paletteQuery])

  const displayName = user?.fullName || user?.full_name || user?.username || "Admin User"
  const displayUsername = user?.username || "admin"
  const displayRole = user?.roleName || (user?.roleId === 5 ? "Super Admin" : "Admin")
  const initial = (user?.username || displayName || "A").charAt(0).toUpperCase()

  return (
    <div
      className="min-h-screen flex text-slate-800 max-w-full [overflow-x:clip]"
      style={{
        background: "linear-gradient(180deg, #e7f1fd 0%, #eef5fe 45%, #f4f8ff 100%)",
      }}
    >
      {/* Top Route Transition Indicator */}
      {pageLoading && (
        <div
          className="fixed top-0 left-0 right-0 h-[3px] z-[9999] pointer-events-none"
          style={{
            background: "linear-gradient(90deg, transparent 0%, #3b82f6 40%, #10b981 60%, transparent 100%)",
          }}
        />
      )}

      {/* Mobile Drawer Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Deep Royal Navy Aurora Sidebar */}
      <aside
        className={`
          fixed top-0 left-0 h-full z-50 border-r border-white/10 shadow-[4px_0_26px_rgba(4,16,46,0.28)]
          transition-all duration-300 ease-in-out flex flex-col no-print
          ${sidebarCollapsed ? "w-[68px]" : "w-[258px]"}
          ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
        `}
        style={{ background: "linear-gradient(180deg, #041d29 0%, #071b45 14%, #06183d 65%, #041130 100%)" }}
      >
        {/* Brand Header */}
        <div
          className={`relative flex items-center min-h-[64px] py-2 border-b border-white/10 ${
            sidebarCollapsed ? "justify-center px-2" : "px-3.5"
          }`}
        >
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0 flex-1">
            <AlphaEnergyBrandIcon size={36} showGlow={false} />

            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <h1 className="font-black tracking-tight leading-tight text-white text-[13.5px] truncate">
                  Alpha<span className="text-emerald-400">Energy</span>
                </h1>
                <p className="text-[8.5px] text-emerald-300/90 font-bold tracking-widest uppercase mt-0.5 truncate">
                  ⛽ Multi-Station Suite v3.7
                </p>
              </div>
            )}
          </Link>

          {!sidebarCollapsed && (
            <button
              onClick={() => toggleCollapsed(true)}
              title="Collapse sidebar"
              className="hidden lg:flex flex-shrink-0 ml-1 items-center justify-center w-6 h-6 rounded-full bg-white/10 hover:bg-emerald-500/35 border border-white/15 hover:border-emerald-400/60 transition-all text-slate-300 hover:text-white shadow-sm"
            >
              <ChevronLeft size={13} />
            </button>
          )}

          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden ml-auto text-slate-300 hover:text-white p-1"
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        {/* Expand Chevron inside Collapsed Rail */}
        {sidebarCollapsed && (
          <div className="hidden lg:flex justify-center pt-2">
            <button
              onClick={() => toggleCollapsed(false)}
              title="Expand sidebar"
              className="flex items-center justify-center w-8 h-6 rounded-lg bg-white/10 hover:bg-emerald-500/80 border border-white/15 text-slate-300 hover:text-white transition-all"
            >
              <ChevronRight size={13} />
            </button>
          </div>
        )}

        {/* Accordion Navigation */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden py-3 px-2.5 space-y-0.5 aurora-sidebar-scroll">
          {/* Quick Mode / Desk Switcher Pill (AlphaChurch Signature) */}
          {!sidebarCollapsed && (
            <div className="mb-2.5 px-1">
              <div className="p-1 rounded-xl bg-white/5 border border-white/10 grid grid-cols-3 gap-1">
                {[
                  { label: "Forecourt", href: "/dashboard/station-pumps", activeCls: "bg-emerald-500 text-white shadow" },
                  { label: "M-Pesa", href: "/dashboard/mpesa", activeCls: "bg-blue-500 text-white shadow" },
                  { label: "Shifts", href: "/dashboard/shifts", activeCls: "bg-indigo-500 text-white shadow" },
                ].map((opt) => {
                  const hit = isActive(opt.href)
                  return (
                    <Link
                      key={opt.href}
                      href={opt.href}
                      onClick={() => setSidebarOpen(false)}
                      className={`py-1 rounded-lg text-[10px] font-black text-center transition-all ${
                        hit ? opt.activeCls : "text-slate-300 hover:text-white hover:bg-white/10"
                      }`}
                    >
                      {opt.label}
                    </Link>
                  )
                })}
              </div>
            </div>
          )}

          {visibleMenuGroups.map((group) => {
            const isExpanded = expandedGroups[group.name]
            const GroupIcon = group.icon
            const isGroupActive = group.items.some((item) => isActive(item.href))

            if (!group.label || !group.collapsible) {
              return group.items.map((item) => {
                const ItemIcon = item.icon
                const active = isActive(item.href)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-semibold transition-all mb-1.5 ${
                      active
                        ? "bg-gradient-to-r from-emerald-500 to-green-500 text-white shadow-[0_4px_14px_rgba(16,185,129,0.45)]"
                        : "text-slate-300 hover:bg-white/10 hover:text-white"
                    } ${sidebarCollapsed ? "justify-center px-2" : ""}`}
                    title={sidebarCollapsed ? item.label : undefined}
                  >
                    <ItemIcon size={18} className={active ? "text-white" : "text-slate-300"} />
                    {!sidebarCollapsed && <span>{item.label}</span>}
                    {active && !sidebarCollapsed && <div className="ml-auto w-1.5 h-1.5 rounded-full bg-white" />}
                  </Link>
                )
              })
            }

            return (
              <div key={group.name} className="mb-0.5">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.name)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all ${
                    isGroupActive
                      ? "text-emerald-300 bg-white/10 font-semibold"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  } ${sidebarCollapsed ? "justify-center px-2" : ""}`}
                  title={sidebarCollapsed ? group.label : undefined}
                >
                  {GroupIcon && (
                    <GroupIcon size={17} className={isGroupActive ? "text-emerald-400" : "text-slate-300"} />
                  )}
                  {!sidebarCollapsed && (
                    <>
                      <span className="flex-1 text-left truncate">{group.label}</span>
                      <ChevronDown
                        size={14}
                        className={`text-slate-400 transition-transform duration-200 ${
                          isExpanded ? "rotate-180 text-emerald-300" : ""
                        }`}
                      />
                    </>
                  )}
                </button>

                <div
                  className={`overflow-hidden transition-all duration-200 ease-in-out ${
                    isExpanded && !sidebarCollapsed ? "max-h-[900px] opacity-100" : "max-h-0 opacity-0"
                  }`}
                >
                  <div className="ml-[20px] pl-3 mt-1 space-y-0.5 border-l border-white/15">
                    {group.items.map((item) => {
                      const ItemIcon = item.icon
                      const active = isActive(item.href)
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setSidebarOpen(false)}
                          className={`flex items-center gap-2 px-2.5 py-[7px] rounded-lg text-[12.5px] transition-all ${
                            active
                              ? "text-white bg-gradient-to-r from-emerald-500/90 to-teal-500/80 font-semibold shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
                              : "text-slate-300/90 hover:text-white hover:bg-white/10"
                          }`}
                        >
                          <ItemIcon size={14} className={active ? "text-white" : "text-slate-400"} />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      )
                    })}
                  </div>
                </div>
              </div>
            )
          })}
        </nav>

        {/* Bottom User Profile Panel */}
        <div className={`border-t border-white/10 ${sidebarCollapsed ? "p-2" : "p-3"}`}>
          {!sidebarCollapsed ? (
            <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white/10 border border-white/10 hover:bg-white/15 transition-colors">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-black shadow-sm ring-1 ring-white/25 flex-shrink-0"
                style={{ background: "linear-gradient(135deg, #10b981, #0284c7)" }}
              >
                {initial}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[12.5px] font-semibold text-white truncate">{displayName}</p>
                <p className="text-[10.5px] text-emerald-300 capitalize font-medium truncate">{displayRole}</p>
              </div>
              <button
                onClick={handleLogout}
                className="p-1.5 text-slate-300 hover:text-rose-300 hover:bg-rose-500/20 rounded-lg transition-colors"
                title="Logout"
              >
                <LogOut size={15} />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-black ring-1 ring-white/25"
                style={{ background: "linear-gradient(135deg, #10b981, #0284c7)" }}
              >
                {initial}
              </div>
              <button
                onClick={handleLogout}
                className="p-1.5 text-slate-300 hover:text-rose-300 hover:bg-rose-500/20 rounded-lg transition-colors"
                title="Logout"
              >
                <LogOut size={15} />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Container */}
      <main
        className={`flex-1 flex flex-col min-h-screen transition-all duration-300 ${
          sidebarCollapsed ? "lg:ml-[68px]" : "lg:ml-[258px]"
        } min-w-0 max-w-full [overflow-x:clip]`}
      >
        {/* Floating Pearl-White Aurora Wave Navbar */}
        <div
          className="sticky top-0 z-[60] pt-2.5 pb-1.5 px-3 sm:px-4 lg:px-6 no-print backdrop-blur-md"
          style={{
            background:
              "linear-gradient(180deg, rgba(231,241,253,0.98) 0%, rgba(238,245,254,0.92) 78%, rgba(238,245,254,0) 100%)",
          }}
        >
          <div className="relative bg-white/95 backdrop-blur-xl rounded-[20px] border border-white shadow-[0_10px_30px_-8px_rgba(15,40,90,0.14),0_2px_6px_rgba(15,23,42,0.05)] px-3.5 sm:px-5 py-2">
            {/* Aurora Top/Left Ribbon Wave Backdrop */}
            <div
              className="absolute inset-0 overflow-hidden rounded-[20px] pointer-events-none select-none"
              aria-hidden="true"
            >
              <div
                className="absolute inset-0 opacity-[0.22]"
                style={{
                  backgroundImage: "radial-gradient(circle, #94a3b8 1px, transparent 1px)",
                  backgroundSize: "12px 12px",
                }}
              />
              <svg className="absolute inset-0 w-full h-full" viewBox="0 0 1440 80" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="energyNavAuroraTop" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#16a34a" />
                    <stop offset="10%" stopColor="#047857" />
                    <stop offset="28%" stopColor="#071e4e" />
                    <stop offset="56%" stopColor="#082864" />
                    <stop offset="76%" stopColor="#10b981" />
                    <stop offset="92%" stopColor="#4ade80" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="#4ade80" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="energyNavAuroraGlow" x1="0%" y1="100%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#22c55e" stopOpacity="0.95" />
                    <stop offset="45%" stopColor="#0284c7" stopOpacity="0.6" />
                    <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  d="M0,0 L1320,0 C1180,14 980,26 830,13 C670,-1 520,24 310,13 C120,3 65,45 48,80 L0,80 Z"
                  fill="url(#energyNavAuroraTop)"
                />
                <path
                  d="M0,55 C24,25 76,6 185,12 C105,20 75,52 56,80 L0,80 Z"
                  fill="url(#energyNavAuroraGlow)"
                />
              </svg>
            </div>

            <header className="relative z-10 flex items-center justify-between gap-2.5 sm:gap-3 pt-1">
              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="lg:hidden p-2 rounded-full bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 transition-colors"
                  title="Open Menu"
                >
                  <Menu size={19} strokeWidth={2.2} />
                </button>
                <div
                  className="hidden sm:flex items-center gap-3 bg-[#f5f8fd] hover:bg-white border border-slate-200/90 rounded-full px-4 py-1.5 w-44 md:w-64 xl:w-80 cursor-pointer shadow-[inset_0_1px_2px_rgba(15,23,42,0.03),0_2px_8px_rgba(30,64,175,0.06)] transition-all duration-200 group"
                  onClick={() => setPaletteOpen(true)}
                  title="Command Palette (Ctrl+K)"
                >
                  <Search
                    className="text-slate-500 group-hover:text-emerald-600 transition-colors shrink-0"
                    size={15}
                    strokeWidth={2.4}
                  />
                  <span className="text-xs text-slate-500 group-hover:text-slate-700 select-none flex-1 font-medium truncate">
                    Search stations, M-Pesa, reports...
                  </span>
                  <span className="text-[10px] text-slate-600 font-mono font-bold bg-white px-2.5 py-0.5 rounded-full border border-slate-200/90 shrink-0">
                    Ctrl + K
                  </span>
                </div>
                <button
                  onClick={() => setPaletteOpen(true)}
                  className="sm:hidden w-9 h-9 rounded-full bg-[#f5f8fd] border border-slate-200 text-slate-600 flex items-center justify-center"
                  title="Search"
                >
                  <Search size={16} />
                </button>
              </div>

              {/* Right Controls */}
              <div ref={navDropdownRef} className="flex items-center gap-2">
                {/* Live Forecourt Pill */}
                <Link
                  href="/dashboard/station-pumps"
                  className="hidden md:flex items-center gap-1.5 bg-[#f1f6fd] hover:bg-emerald-50 border border-slate-200/90 rounded-full px-3 py-1.5 text-[10.5px] font-black text-slate-700 transition-all shadow-inner"
                  title="Station & Pump Forecourt Monitor"
                >
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                  <span>Forecourt Live</span>
                </Link>

                {/* Maximise Fullscreen Button */}
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="w-9 h-9 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/90 text-emerald-700 flex items-center justify-center shadow-[0_2px_8px_rgba(16,185,129,0.16)] hover:scale-105 transition-all"
                  title={isFullscreen ? "Exit Fullscreen" : "Maximise Screen"}
                >
                  {isFullscreen ? <Minimize2 size={15} strokeWidth={2.3} /> : <Maximize2 size={15} strokeWidth={2.3} />}
                </button>

                {/* M-Pesa & C2B Alerts Bell */}
                <Link
                  href="/dashboard/c2b-payments"
                  className="relative w-9 h-9 rounded-full bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-600 hover:text-blue-600 flex items-center justify-center shadow-[0_2px_8px_rgba(15,23,42,0.06)] hover:scale-105 transition-all"
                  title="C2B Payments & Forecourt Alerts"
                >
                  <Bell size={16} strokeWidth={2.2} />
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-gradient-to-tr from-rose-500 to-red-500 text-white rounded-full text-[9px] font-black flex items-center justify-center shadow-[0_2px_6px_rgba(239,68,68,0.45)]">
                    <Zap size={9} strokeWidth={2.8} />
                  </span>
                </Link>

                {/* Security Fortress Shortcut */}
                <Link
                  href="/dashboard/security"
                  className="w-9 h-9 rounded-full bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-600 hover:text-emerald-600 flex items-center justify-center shadow-[0_2px_8px_rgba(15,23,42,0.06)] hover:scale-105 transition-all"
                  title="Security Fortress & Anti-Fraud Shield"
                >
                  <Shield size={15} strokeWidth={2.2} />
                </Link>

                {/* Quick Screen Lock (Preserves Open Page & Work) */}
                <button
                  type="button"
                  onClick={() => triggerAppLockScreen()}
                  className="w-9 h-9 rounded-full bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-600 hover:text-amber-600 flex items-center justify-center shadow-[0_2px_8px_rgba(15,23,42,0.06)] hover:scale-105 transition-all"
                  title="Lock Screen (Keeps Current Page Open)"
                >
                  <Lock size={15} strokeWidth={2.2} />
                </button>

                {/* Settings Button — Developer / Super Admin ONLY */}
                {canOpenSettings && (
                  <Link
                    href="/dashboard/settings"
                    className="w-9 h-9 rounded-full bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-600 hover:text-blue-600 flex items-center justify-center shadow-[0_2px_8px_rgba(15,23,42,0.06)] hover:scale-105 transition-all"
                    title="Settings (Super Admin Only)"
                  >
                    <Settings size={16} strokeWidth={2.2} />
                  </Link>
                )}

                <div className="hidden sm:block h-6 w-[1px] bg-slate-200/90 mx-0.5" />

                {/* + New Action Gradient Pill Dropdown */}
                <div className="relative z-[100]">
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewActionMenu((v) => !v)
                      setShowUserMenu(false)
                    }}
                    className="flex items-center gap-1.5 text-white font-bold text-xs px-3.5 sm:px-4 py-2 rounded-full border border-emerald-300/40 shadow-[0_6px_18px_rgba(5,150,105,0.3)] hover:shadow-[0_8px_24px_rgba(5,150,105,0.42)] hover:scale-[1.02] active:scale-95 transition-all duration-200 whitespace-nowrap"
                    style={{ background: "linear-gradient(95deg, #1d4ed8 0%, #059669 58%, #16a34a 100%)" }}
                  >
                    <Plus size={15} strokeWidth={2.8} />
                    <span className="font-bold tracking-wide hidden xs:inline sm:inline">New Action</span>
                    <ChevronDown
                      size={13}
                      strokeWidth={2.4}
                      className={`transition-transform duration-200 ${showNewActionMenu ? "rotate-180" : ""}`}
                    />
                  </button>

                  {showNewActionMenu && (
                    <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl shadow-2xl border border-slate-200 p-2 z-[120]">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider px-3 py-1.5">
                        Quick Shortcuts
                      </p>
                      <Link
                        href="/dashboard/sales"
                        onClick={() => setShowNewActionMenu(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700"
                      >
                        <Wallet size={15} className="text-emerald-600" /> Record Fuel Sale
                      </Link>
                      <Link
                        href="/dashboard/shifts"
                        onClick={() => setShowNewActionMenu(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                      >
                        <Clock size={15} className="text-blue-600" /> Start / Close Shift
                      </Link>
                      <Link
                        href="/dashboard/refills"
                        onClick={() => setShowNewActionMenu(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-amber-50 hover:text-amber-700"
                      >
                        <Truck size={15} className="text-amber-600" /> Log Fuel Refill
                      </Link>
                      <Link
                        href="/dashboard/dip-readings"
                        onClick={() => setShowNewActionMenu(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-cyan-50 hover:text-cyan-700"
                      >
                        <Gauge size={15} className="text-cyan-600" /> Record Dip Reading
                      </Link>
                      <Link
                        href="/dashboard/mpesa"
                        onClick={() => setShowNewActionMenu(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700"
                      >
                        <Smartphone size={15} className="text-emerald-600" /> M-Pesa STK &amp; Status
                      </Link>
                      <Link
                        href="/dashboard/expenses"
                        onClick={() => setShowNewActionMenu(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Receipt size={15} className="text-rose-500" /> Add Station Expense
                      </Link>
                    </div>
                  )}
                </div>

                {/* User Profile Pill Far Right */}
                <div className="relative z-[100]">
                  <button
                    type="button"
                    onClick={() => {
                      setShowUserMenu((v) => !v)
                      setShowNewActionMenu(false)
                    }}
                    className="flex items-center gap-2 bg-white hover:bg-slate-50 border border-slate-200/90 rounded-full pl-1 pr-3 py-1 shadow-[0_2px_10px_rgba(30,58,138,0.08)] hover:border-blue-300 transition-all cursor-pointer"
                  >
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center text-white font-black text-xs shadow-[0_2px_8px_rgba(37,99,235,0.4)] flex-shrink-0"
                      style={{ background: "linear-gradient(135deg,#2563eb 0%,#1d4ed8 100%)" }}
                    >
                      {initial}
                    </div>
                    <div className="hidden md:block text-left leading-tight">
                      <p className="text-[11px] font-black text-slate-900 tracking-tight leading-none uppercase">
                        {displayName}
                      </p>
                      <p className="text-[9.5px] text-slate-500 font-semibold capitalize leading-none mt-0.5">
                        {displayRole}
                      </p>
                    </div>
                    <ChevronDown
                      size={13}
                      strokeWidth={2.4}
                      className={`text-slate-500 hidden md:block transition-transform duration-200 ${
                        showUserMenu ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {showUserMenu && (
                    <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-2xl shadow-2xl border border-slate-200 z-[120] overflow-hidden">
                      <div className="px-4 py-3 bg-gradient-to-r from-emerald-600 via-teal-600 to-blue-700 text-white">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-white font-black text-base">
                            {initial}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-sm truncate">{displayName}</p>
                            <p className="text-emerald-100 text-xs truncate">@{displayUsername}</p>
                            <span className="inline-block mt-0.5 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 bg-white/20 rounded-full">
                              {displayRole}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="p-2 space-y-0.5">
                        {canOpenSettings && (
                          <Link
                            href="/dashboard/settings"
                            onClick={() => setShowUserMenu(false)}
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 text-xs font-semibold"
                          >
                            <User size={14} /> Station Settings (Super Admin)
                          </Link>
                        )}
                        <Link
                          href="/dashboard/users"
                          onClick={() => setShowUserMenu(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 text-xs font-semibold"
                        >
                          <Key size={14} /> Users &amp; Passwords
                        </Link>
                        <Link
                          href="/dashboard/backup"
                          onClick={() => setShowUserMenu(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 hover:bg-blue-50 hover:text-blue-700 text-xs font-semibold"
                        >
                          <Database size={14} /> Database Backup (.ZIP)
                        </Link>
                        <Link
                          href="/dashboard/roles"
                          onClick={() => setShowUserMenu(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 text-xs font-semibold"
                        >
                          <Shield size={14} /> Roles &amp; Permissions
                        </Link>
                        <hr className="my-1 border-slate-100" />
                        <button
                          type="button"
                          onClick={() => {
                            setShowUserMenu(false)
                            triggerAppLockScreen()
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-amber-700 hover:bg-amber-50 text-xs font-bold"
                        >
                          <Lock size={14} /> Lock Screen (Keep Page)
                        </button>
                        <button
                          onClick={handleLogout}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-red-600 hover:bg-red-50 text-xs font-bold"
                        >
                          <LogOut size={14} /> Sign Out
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </header>
          </div>
        </div>

        {/* Page Content */}
        <div className="px-3 sm:px-4 lg:px-6 pt-3 pb-6 flex-1 min-w-0 max-w-full [overflow-x:clip]">
          {children}
        </div>

        {/* Persistent Enterprise POS Bottom Taskbar */}
        <PosBottomTaskbar />
      </main>

      {/* Command Palette (Ctrl+K) */}
      {paletteOpen && (
        <div
          className="fixed inset-0 z-[120] bg-slate-900/55 backdrop-blur-sm flex items-start justify-center pt-20 p-4"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="bg-white rounded-[24px] border border-white shadow-[0_24px_60px_rgba(4,17,48,0.35)] w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3.5 border-b border-slate-100 bg-[#f8faff]">
              <Search className="w-4 h-4 text-blue-600" />
              <input
                autoFocus
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="Jump to module (e.g. Stations, M-Pesa, Refills, Payroll)..."
                className="flex-1 text-sm font-medium bg-transparent focus:outline-none text-slate-800 placeholder-slate-400"
              />
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                className="text-[10px] font-black text-slate-500 bg-white px-2 py-0.5 rounded-full border border-slate-200"
              >
                ESC
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
              {paletteItems.map((item) => {
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => {
                      setPaletteOpen(false)
                      setPaletteQuery("")
                    }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-colors"
                  >
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
                      <Icon size={16} />
                    </div>
                    <span className="flex-1">{item.label}</span>
                    <span className="text-[10px] text-slate-400 font-mono">{item.href.replace("/dashboard", "") || "/"}</span>
                  </Link>
                )
              })}
              {paletteItems.length === 0 && (
                <p className="text-center text-xs text-slate-400 py-8 font-medium">No matching modules found</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
