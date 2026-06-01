"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import {
  LayoutDashboard,
  Warehouse,
  Package,
  TruckIcon,
  ArrowRightLeft,
  ShoppingCart,
  UtensilsCrossed,
  ClipboardList,
  Receipt,
  DollarSign,
  Users,
  Settings,
  BarChart3,
  LogOut,
  Store,
  QrCode,
  Bell,
  Layers,
  BookOpen,
  CreditCard,
} from "lucide-react"
import { toast } from "sonner"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
} from "@/components/ui/sidebar"

const navGroups = [
  {
    label: "General",
    items: [
      { href: "/admin", label: "Tableau de bord", icon: LayoutDashboard },
      { href: "/admin/notifications", label: "Notifications", icon: Bell },
    ],
  },
  {
    label: "Entrepot",
    items: [
      { href: "/admin/warehouse/products", label: "Produits", icon: Package },
      { href: "/admin/warehouse/categories", label: "Categories", icon: Layers },
      { href: "/admin/warehouse/suppliers", label: "Fournisseurs", icon: TruckIcon },
      { href: "/admin/warehouse/entries", label: "Approvisionnements", icon: Warehouse },
      { href: "/admin/warehouse/exits", label: "Sorties", icon: ArrowRightLeft },
      { href: "/admin/warehouse/stock", label: "Stock Entrepot", icon: ClipboardList },
    ],
  },
  {
    label: "Point de Vente",
    items: [
      { href: "/admin/pos/menu", label: "Menu", icon: UtensilsCrossed },
      { href: "/admin/pos/orders", label: "Commandes", icon: ShoppingCart },
      { href: "/admin/pos/privileged-clients", label: "Clients Privilégiés", icon: Users },
      { href: "/admin/pos/tables", label: "Tables", icon: Store },
      { href: "/admin/pos/billing", label: "Facturation", icon: Receipt },
      { href: "/admin/pos/credits", label: "Credits", icon: CreditCard },
      { href: "/admin/pos/cash", label: "Caisse", icon: DollarSign },
      { href: "/admin/pos/stock", label: "Stock POS", icon: Package },
    ],
  },
  {
    label: "Administration",
    items: [
      { href: "/admin/users", label: "Utilisateurs", icon: Users },
      { href: "/admin/pos-locations", label: "Points de vente", icon: Store },
      { href: "/admin/reports", label: "Rapports", icon: BarChart3 },
      { href: "/admin/accounting", label: "Comptabilite", icon: BookOpen },
      { href: "/admin/qr-menu", label: "QR Menu", icon: QrCode },
      { href: "/admin/settings", label: "Parametres", icon: Settings },
    ],
  },
]

export function AdminSidebar() {
  const pathname = usePathname()
  const router = useRouter()

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" })
    toast.success("Deconnexion reussie")
    router.push("/")
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border p-4">
        <div className="flex items-center gap-3 overflow-hidden">
          <img
            src="/images/eclipse-20lounge-20bar-20blanc-20-281-29.png"
            alt="Eclipse"
            className="h-9 w-9 shrink-0 object-contain"
          />
          <div className="flex flex-col truncate group-data-[collapsible=icon]:hidden">
            <h2 className="font-serif text-lg font-bold leading-tight text-sidebar-foreground">Eclipse</h2>
            <p className="text-[10px] tracking-widest text-muted-foreground uppercase">Lunc Bar</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent className="py-4">
        {navGroups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel className="group-data-[collapsible=icon]:hidden">{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const isActive = pathname === item.href || (item.href !== "/admin" && pathname.startsWith(item.href))
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={isActive}
                        tooltip={item.label}
                        className={cn(
                          isActive && "bg-sidebar-primary text-sidebar-primary-foreground"
                        )}
                      >
                        <Link href={item.href}>
                          <item.icon className="h-4 w-4" />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={handleLogout}
              className="text-sidebar-foreground hover:bg-destructive/20 hover:text-destructive"
              tooltip="Deconnexion"
            >
              <LogOut className="h-4 w-4" />
              <span>Deconnexion</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
