"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import useSWR from "swr"
import { cn } from "@/lib/utils"
import {
  Package,
  Layers,
  TruckIcon,
  Warehouse,
  ArrowRightLeft,
  ClipboardList,
  LogOut,
  Bell,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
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

const fetcher = (url: string) => fetch(url).then((r) => r.json())

const navItems = [
  { href: "/warehouse", label: "Stock", icon: ClipboardList },
  { href: "/warehouse/products", label: "Produits", icon: Package },
  { href: "/warehouse/categories", label: "Categories", icon: Layers },
  { href: "/warehouse/suppliers", label: "Fournisseurs", icon: TruckIcon },
  { href: "/warehouse/entries", label: "Approvisionnements", icon: Warehouse },
  { href: "/warehouse/exits", label: "Sorties", icon: ArrowRightLeft },
]

export function WarehouseSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const { data: session } = useSWR("/api/auth/session", fetcher)
  const { data: notifications } = useSWR("/api/notifications?unread=true", fetcher)

  const unreadCount = notifications?.length || 0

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
            className="h-8 w-8 shrink-0 object-contain"
          />
          <div className="flex flex-col truncate group-data-[collapsible=icon]:hidden">
            <h2 className="font-serif text-base font-bold leading-tight text-sidebar-foreground">Eclipse</h2>
            <p className="text-[9px] tracking-widest text-primary uppercase">Entrepot</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent className="py-4">
        {session?.user && (
          <SidebarGroup className="group-data-[collapsible=icon]:hidden">
            <SidebarGroupContent className="px-2 py-1">
              <p className="truncate text-sm font-medium text-sidebar-foreground">{session.user.full_name}</p>
              <p className="text-[10px] text-muted-foreground">Magasinier</p>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        <SidebarGroup>
          <SidebarMenu>
            {navItems.map((item) => {
              const isActive = pathname === item.href || (item.href !== "/warehouse" && pathname.startsWith(item.href))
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
        </SidebarGroup>

        <SidebarGroup>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                isActive={pathname === "/warehouse/notifications"}
                tooltip="Notifications"
                className={cn(
                  pathname === "/warehouse/notifications" && "bg-sidebar-primary text-sidebar-primary-foreground"
                )}
              >
                <Link href="/warehouse/notifications" className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-3">
                    <Bell className="h-4 w-4" />
                    <span>Notifications</span>
                  </div>
                  {unreadCount > 0 && (
                    <Badge variant="destructive" className="h-5 min-w-5 px-1 text-[10px] group-data-[collapsible=icon]:hidden">{unreadCount}</Badge>
                  )}
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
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
