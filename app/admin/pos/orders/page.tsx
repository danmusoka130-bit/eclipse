"use client"

import React, { useEffect, useState } from "react"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import { Textarea } from "@/components/ui/textarea"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Plus, Minus, CreditCard, Edit2, Check, Lock, X, Clock, ChefHat, CheckCircle2, UtensilsCrossed, Ban, Printer, Loader2, ShoppingCart, Receipt, Search, Download } from "lucide-react"
import * as XLSX from "xlsx"
import { generateThermalReceipt, generateOrderReceipt, generateKitchenReceipt, openPrintWindow } from "@/lib/pdf-generator"

const fetcher = (url: string) => fetch(url).then((r) => r.json())

const statusConfig: Record<string, { label: string; color: string; bgColor: string; icon: React.ReactNode }> = {
  received: { label: "En cours", color: "text-blue-400", bgColor: "bg-blue-500/20 border-blue-500/40", icon: <Clock className="h-5 w-5" /> },
  cancelled: { label: "Annulee", color: "text-red-400", bgColor: "bg-red-500/20 border-red-500/40", icon: <Ban className="h-5 w-5" /> },
  closed: { label: "Cloturee", color: "text-violet-400", bgColor: "bg-violet-500/20 border-violet-500/40", icon: <Lock className="h-5 w-5" /> },
  credit: { label: "A credit", color: "text-orange-400", bgColor: "bg-orange-500/20 border-orange-500/40", icon: <CreditCard className="h-5 w-5" /> },
}

const statusTabs = ["all", "received", "credit", "closed"]
const statusTabLabels: Record<string, string> = {
  all: "Toutes", received: "En cours", credit: "A credit", closed: "Cloturees"
}

interface CartItem { menuItemId: string; itemName: string; unitPrice: number; quantity: number; optionsTotal: number }
interface OrderType { id: string; order_number: string; status: string; total: number; subtotal: number; discount_amount: number; table_number: string; order_type: string; client_name: string; waiter_id?: string; waiter_name?: string; created_at: string; items: { id: string; menu_item_id: string; item_name: string; quantity: number; unit_price: number; total: number; options_total: number }[] }

export default function OrdersPage() {
  const { data: session } = useSWR("/api/auth/session", fetcher)
  const { data: locations } = useSWR("/api/pos-locations", fetcher)
  const [selectedPos, setSelectedPos] = useState("")
  const [filterWaiterId, setFilterWaiterId] = useState("all")
  const [filterDate, setFilterDate] = useState(() => new Date().toISOString().split("T")[0])
  const ordersUrl = selectedPos ? `/api/pos/orders?posId=${selectedPos}${filterWaiterId !== "all" ? `&waiterId=${filterWaiterId}` : ""}${filterDate ? `&date=${filterDate}` : ""}` : null
  const { data: orders, mutate } = useSWR(ordersUrl, fetcher, { refreshInterval: 5000 })
  const { data: menuItems } = useSWR(selectedPos ? `/api/pos/menu?posId=${selectedPos}` : null, fetcher)
  const { data: menuCategories } = useSWR(selectedPos ? `/api/pos/menu-categories?posId=${selectedPos}` : null, fetcher)
  const { data: tables } = useSWR(selectedPos ? `/api/pos/tables?posId=${selectedPos}` : null, fetcher)
  const { data: waiters } = useSWR("/api/users?role=waiter,cashier", fetcher)
  const { data: settings } = useSWR("/api/settings", fetcher)
  const { data: privilegedClients } = useSWR("/api/admin/privileged-clients", fetcher)

  useEffect(() => {
    if (session?.user?.point_of_sale_id) {
      setSelectedPos(session.user.point_of_sale_id)
    } else if (locations?.length === 1) {
      setSelectedPos(locations[0].id)
    }
  }, [session, locations])

  const [activeTab, setActiveTab] = useState("all")
  const [open, setOpen] = useState(false)
  const [cart, setCart] = useState<CartItem[]>([])
  const [tableId, setTableId] = useState("")
  const [orderType, setOrderType] = useState("dine_in")
  const [clientName, setClientName] = useState("")
  const [isPrivileged, setIsPrivileged] = useState(false)
  const [privilegedClientId, setPrivilegedClientId] = useState("")
  const [privilegedPrices, setPrivilegedPrices] = useState<Record<string, number>>({})
  const [notes, setNotes] = useState("")

  // Fetch privileged prices when client changes
  useEffect(() => {
    async function fetchPrices() {
      if (isPrivileged && privilegedClientId) {
        try {
          const res = await fetch(`/api/admin/privileged-clients/${privilegedClientId}/prices`)
          const data = await res.json()
          const prices: Record<string, number> = {}
          data.forEach((p: any) => {
            prices[p.menu_item_id] = Number(p.custom_price)
          })
          setPrivilegedPrices(prices)
          
          // Update client name
          const client = (privilegedClients || []).find((c: any) => c.id === privilegedClientId)
          if (client) setClientName(client.name)

          // Update existing cart items prices
          setCart(prev => prev.map(item => {
            const customPrice = prices[item.menuItemId]
            if (customPrice !== undefined) {
              return { ...item, unitPrice: customPrice }
            } else {
              // Revert to original menu price if custom price removed
              const originalItem = (menuItems || []).find((m: any) => m.id === item.menuItemId)
              return { ...item, unitPrice: originalItem ? Number(originalItem.price) : item.unitPrice }
            }
          }))
        } catch (err) {
          console.error("Error fetching privileged prices:", err)
        }
      } else {
        setPrivilegedPrices({})
        if (!isPrivileged) {
          // Revert cart to standard prices
          setCart(prev => prev.map(item => {
            const originalItem = (menuItems || []).find((m: any) => m.id === item.menuItemId)
            return { ...item, unitPrice: originalItem ? Number(originalItem.price) : item.unitPrice }
          }))
        }
      }
    }
    fetchPrices()
  }, [isPrivileged, privilegedClientId, privilegedClients, menuItems])

  const [selectedOrderWaiter, setSelectedOrderWaiter] = useState("")
  const [discount, setDiscount] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [listSearchQuery, setListSearchQuery] = useState("")
  const [editSearchQuery, setEditSearchQuery] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Selected order for detail view
  const [selectedOrder, setSelectedOrder] = useState<OrderType | null>(null)

  // Edit order modal
  const [editingOrder, setEditingOrder] = useState<{ id: string; items: CartItem[] } | null>(null)
  const [editCart, setEditCart] = useState<CartItem[]>([])

  // Payment modal
  const [payingOrder, setPayingOrder] = useState<{ id: string; total: number; order_number: string } | null>(null)
  const [paymentMethod, setPaymentMethod] = useState("cash")
  const [amountCash, setAmountCash] = useState("")
  const [amountMobile, setAmountMobile] = useState("")
  const [amountCard, setAmountCard] = useState("")
  const [selectedWaiter, setSelectedWaiter] = useState("")

  // Cancel order modal
  const [cancellingOrder, setCancellingOrder] = useState<{ id: string; order_number: string } | null>(null)
  const [cancelReason, setCancelReason] = useState("")
  const [isCancelling, setIsCancelling] = useState(false)

  const company = {
    name: settings?.restaurant_name || "Eclipse Lunc Bar",
    address: settings?.restaurant_address || "",
    phone: settings?.restaurant_phone || "",
    currency: settings?.currency || "CDF",
    tvaRate: settings?.tva_rate || "18",
  }

  const handlePrint = async (type: "kitchen" | "order" | "receipt", html: string, orderId?: string | number) => {
    const usePrintServer = settings?.use_print_server === "true" || settings?.use_print_server === true
    
    if (usePrintServer) {
      try {
        await fetch("/api/print-queue", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jobType: type,
            content: html,
            orderId: orderId
          })
        })
        toast.success(`Impression ${type} envoyée au serveur`)
      } catch (error) {
        console.error("Print Queue Error:", error)
        toast.error("Erreur d'envoi à l'imprimante centralisée")
        openPrintWindow(html) // Fallback to browser
      }
    } else {
      openPrintWindow(html)
    }
  }

  // Filter orders by status tab and search query
  const ordersList = Array.isArray(orders) ? orders : []
  const filteredOrders = ordersList.filter((order: OrderType) => {
    const matchesTab = activeTab === "all" ? order.status !== "cancelled" : order.status === activeTab
    const matchesSearch = order.order_number.toLowerCase().includes(listSearchQuery.toLowerCase()) || 
                         (order.client_name || "").toLowerCase().includes(listSearchQuery.toLowerCase())
    return matchesTab && matchesSearch
  })

  // Count by status
  const countByStatus = (status: string) => ordersList.filter((o: OrderType) => o.status === status).length

  const exportToExcel = () => {
    const dataToExport = filteredOrders.map((o: OrderType) => ({
      "N° Commande": o.order_number,
      Date: new Date(o.created_at).toLocaleString("fr-FR"),
      Statut: statusConfig[o.status]?.label || o.status,
      Client: o.client_name || "-",
      Table: o.table_number || "-",
      Serveur: o.waiter_name || "-",
      Total: Number(o.total || 0)
    }))

    const worksheet = XLSX.utils.json_to_sheet(dataToExport)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, "Commandes")
    XLSX.writeFile(workbook, `commandes_${filterDate || "toutes"}.xlsx`)
    toast.success("Fichier Excel genere")
  }

  function addToCart(item: { id: string; name: string; price: number }) {
    const unitPrice = (isPrivileged && privilegedPrices[item.id] !== undefined) 
      ? privilegedPrices[item.id] 
      : Number(item.price);

    setCart((prev) => {
      const existing = prev.find((c) => c.menuItemId === item.id)
      if (existing) return prev.map((c) => c.menuItemId === item.id ? { ...c, quantity: c.quantity + 1, unitPrice } : c)
      return [...prev, { menuItemId: item.id, itemName: item.name, unitPrice, quantity: 1, optionsTotal: 0 }]
    })
  }

  function updateQty(menuItemId: string, delta: number) {
    setCart((prev) => prev.map((c) => c.menuItemId === menuItemId ? { ...c, quantity: Math.max(0, c.quantity + delta) } : c).filter((c) => c.quantity > 0))
  }

  const cartSubtotal = cart.reduce((sum, c) => sum + c.quantity * c.unitPrice, 0)
  const cartDiscount = Number(discount) || 0
  const cartTotal = Math.max(0, cartSubtotal - cartDiscount)

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault()
    if (cart.length === 0) { toast.error("Panier vide"); return }
    if (!selectedOrderWaiter) { toast.error("Veuillez sélectionner une serveuse"); return }
    setIsSubmitting(true)
    try {
      const res = await fetch("/api/pos/orders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          pointOfSaleId: selectedPos, 
          tableId: tableId || null, 
          orderType, 
          items: cart, 
          notes, 
          clientName, 
          discount: cartDiscount,
          waiterId: selectedOrderWaiter,
          privilegedClientId: isPrivileged ? privilegedClientId : null
        }),
      })
      if (res.ok) {
        const orderData = await res.json()
        toast.success("Commande creee")
        
        // Check for kitchen items
        const kitchenItems = cart.filter(c => {
          const menuItem = (menuItems || []).find((m: any) => m.id === c.menuItemId)
          return menuItem?.requires_kitchen_order === true
        })

        if (kitchenItems.length > 0) {
          const clientHtml = generateOrderReceipt({
            orderNumber: orderData.order_number,
            date: new Date(orderData.created_at).toLocaleString("fr-FR"),
            items: cart.map(c => ({ name: c.itemName, qty: c.quantity, unitPrice: c.unitPrice, total: c.quantity * c.unitPrice })),
            subtotal: cartSubtotal,
            taxAmount: 0,
            total: cartTotal,
            waiterName: (waiters || []).find((w: any) => w.id === selectedOrderWaiter)?.full_name || session?.user?.full_name,
            tableName: tableId ? (tables || []).find((t: { id: string }) => t.id === tableId)?.table_number : undefined,
            clientName: clientName || undefined,
            company,
          })
          handlePrint("order", clientHtml, orderData.id)

          const kitchenHtml = generateKitchenReceipt({
            orderNumber: orderData.order_number,
            date: new Date(orderData.created_at).toLocaleString("fr-FR"),
            items: kitchenItems.map(c => ({ name: c.itemName, qty: c.quantity })),
            waiterName: (waiters || []).find((w: any) => w.id === selectedOrderWaiter)?.full_name || session?.user?.full_name,
            tableName: tableId ? (tables || []).find((t: { id: string }) => t.id === tableId)?.table_number : undefined,
            notes: notes || undefined,
            companyName: company.name
          })
          setTimeout(() => handlePrint("kitchen", kitchenHtml, orderData.id), 500)
        }

        mutate(); setOpen(false); setCart([]); setTableId(""); setNotes(""); setClientName(""); setSelectedOrderWaiter(""); setDiscount(""); setSearchQuery("")
        setIsPrivileged(false); setPrivilegedClientId(""); setPrivilegedPrices({})
      } else { const d = await res.json(); toast.error(d.error || "Erreur") }
    } finally {
      setIsSubmitting(false)
    }
  }

  const filteredMenu = (menuItems || []).filter((m: { is_available: boolean; category_id: string; name: string }) => {
    if (!m.is_available) return false
    const matchesCategory = selectedCategory === "all" || m.category_id === selectedCategory
    const matchesSearch = m.name.toLowerCase().includes(searchQuery.toLowerCase())
    return matchesCategory && matchesSearch
  })

  async function updateOrderStatus(orderId: string, status: string) {
    setIsSubmitting(true)
    try {
      const res = await fetch(`/api/pos/orders/${orderId}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      })
      if (res.ok) { toast.success("Statut mis a jour"); mutate(); setSelectedOrder(null) }
      else { const d = await res.json(); toast.error(d.error || "Erreur") }
    } finally {
      setIsSubmitting(false)
    }
  }

  // Edit order functions
  function startEditingOrder(order: OrderType) {
    const items: CartItem[] = (order.items || []).map(item => ({
      menuItemId: item.menu_item_id,
      itemName: item.item_name,
      unitPrice: Number(item.unit_price),
      quantity: item.quantity,
      optionsTotal: item.options_total || 0,
    }))
    setEditingOrder({ id: order.id, items })
    setEditCart(items)
    setEditSearchQuery("")
  }

  function addToEditCart(item: { id: string; name: string; price: number }) {
    setEditCart((prev) => {
      const existing = prev.find((c) => c.menuItemId === item.id)
      if (existing) return prev.map((c) => c.menuItemId === item.id ? { ...c, quantity: c.quantity + 1 } : c)
      return [...prev, { menuItemId: item.id, itemName: item.name, unitPrice: Number(item.price), quantity: 1, optionsTotal: 0 }]
    })
  }

  function updateEditQty(menuItemId: string, delta: number) {
    setEditCart((prev) => prev.map((c) => c.menuItemId === menuItemId ? { ...c, quantity: Math.max(0, c.quantity + delta) } : c).filter((c) => c.quantity > 0))
  }

  const editCartTotal = editCart.reduce((sum, c) => sum + c.quantity * c.unitPrice, 0)

  async function handleSaveOrderItems() {
    if (!editingOrder) return
    setIsSubmitting(true)
    try {
      const res = await fetch(`/api/pos/orders/${editingOrder.id}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: editCart }),
      })
      if (res.ok) {
        toast.success("Commande mise a jour")

        // Calculer les nouveaux articles pour l'impression cuisine
        const newItems = editCart.filter(newC => {
          const wasExisting = editingOrder.items.find(oldC => oldC.menuItemId === newC.menuItemId);
          if (wasExisting) return newC.quantity > wasExisting.quantity;
          return true;
        }).map(item => {
          const wasExisting = editingOrder.items.find(oldC => oldC.menuItemId === item.menuItemId);
          return { ...item, quantity: wasExisting ? item.quantity - wasExisting.quantity : item.quantity };
        });

        const kitchenItems = newItems.filter(c => {
          const menuItem = (menuItems || []).find((m: any) => m.id === c.menuItemId)
          return menuItem?.requires_kitchen_order === true
        })

        if (kitchenItems.length > 0) {
          const orderData = ordersList.find(o => o.id === editingOrder.id);
          const kitchenHtml = generateKitchenReceipt({
            orderNumber: orderData?.order_number || "MISE À JOUR",
            date: new Date().toLocaleString("fr-FR"),
            items: kitchenItems.map(c => ({ name: c.itemName, qty: c.quantity })),
            waiterName: orderData?.waiter_name,
            tableName: orderData?.table_number,
            companyName: company.name
          })
          handlePrint("kitchen", kitchenHtml, editingOrder.id)
        }

        mutate()
        setEditingOrder(null)
        setEditCart([])
      } else { const d = await res.json(); toast.error(d.error || "Erreur") }
    } finally {
      setIsSubmitting(false)
    }
  }

  // Payment functions
  function startPayment(order: { id: string; total: number; order_number: string; waiter_id?: string }) {
    setPayingOrder(order)
    setAmountCash(String(order.total))
    setPaymentMethod("cash")
    setSelectedWaiter(order.waiter_id || "")
  }

  async function handlePayment() {
    if (!payingOrder) return
    setIsSubmitting(true)
    try {
      const res = await fetch("/api/pos/payments", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: payingOrder.id,
          paymentMethod,
          amountCash: Number(amountCash) || 0,
          amountMobile: Number(amountMobile) || 0,
          amountCard: Number(amountCard) || 0,
          waiterId: selectedWaiter || null,
        }),
      })
      if (res.ok) {
        const payment = await res.json()
        toast.success(`Paiement ${payment.invoice_number} enregistre`)
        handlePrintReceipt(payment.id)
        setPayingOrder(null)
        setAmountCash(""); setAmountMobile(""); setAmountCard("")
        setSelectedOrder(null)
        mutate()
      } else { const d = await res.json(); toast.error(d.error || "Erreur") }
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handlePrintReceipt(paymentId: string) {
    try {
      const res = await fetch(`/api/pos/payments/${paymentId}`)
      const data = await res.json()
      if (!data.invoice_number) return
      const html = generateThermalReceipt({
        invoiceNumber: data.invoice_number, orderNumber: data.order_number,
        date: new Date(data.created_at).toLocaleString("fr-FR"),
        items: (data.items || []).map((i: { item_name: string; quantity: number; unit_price: number; total: number }) => ({ name: i.item_name, qty: i.quantity, unitPrice: Number(i.unit_price), total: Number(i.total) })),
        subtotal: Number(data.subtotal || data.order_total), taxAmount: Number(data.tax_amount || 0),
        total: Number(data.order_total), totalPaid: Number(data.total_paid), change: Number(data.change_amount || 0),
        paymentMethod: data.payment_method, waiterName: data.waiter_name, cashierName: data.cashier_name,
        tableName: data.table_number ? `Table ${data.table_number}` : undefined, clientName: data.client_name, company,
      })
      handlePrint("receipt", html, data.order_id)
    } catch { toast.error("Erreur impression") }
  }

  async function handlePrintOrderReceipt(orderId: string) {
    try {
      const res = await fetch(`/api/pos/payments?orderId=${orderId}`)
      const payments = await res.json()
      if (payments && payments.length > 0) {
        handlePrintReceipt(payments[0].id)
      } else {
        toast.error("Aucun paiement trouve pour cette commande")
      }
    } catch { toast.error("Erreur lors de la recherche du paiement") }
  }

  async function checkAndCloseOrder(orderId: string) {
    const res = await fetch(`/api/pos/orders/${orderId}`)
    const order = await res.json()
    if (!order.is_paid) {
      toast.error("Impossible de cloturer: le paiement n'a pas encore ete effectue")
      return
    }
    updateOrderStatus(orderId, "closed")
  }

  async function handleCancelOrder() {
    if (!cancellingOrder || !cancelReason.trim()) {
      toast.error("Veuillez fournir un motif d'annulation")
      return
    }
    setIsCancelling(true)
    try {
      const res = await fetch(`/api/pos/orders/${cancellingOrder.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled", cancelReason }),
      })
      if (res.ok) {
        toast.success("Commande annulee")
        mutate()
        setCancellingOrder(null)
        setSelectedOrder(null)
        setCancelReason("")
      } else {
        const d = await res.json()
        toast.error(d.error || "Erreur")
      }
    } finally {
      setIsCancelling(false)
    }
  }

  return (
    <div className="flex h-[calc(100vh-100px)] flex-col">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="font-serif text-2xl font-bold text-foreground">Commandes POS</h1>
        <div className="flex items-center gap-3">
          <Select value={selectedPos} onValueChange={setSelectedPos} disabled={isSubmitting}>
            <SelectTrigger className="w-[200px] border-border bg-secondary text-foreground">
              <SelectValue placeholder="Point de vente" />
            </SelectTrigger>
            <SelectContent className="border-border bg-card text-card-foreground">
              {(locations || []).map((l: { id: string; name: string }) => (
                <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {selectedPos && (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button size="lg" className="h-12 bg-primary px-6 text-primary-foreground">
                  <Plus className="mr-2 h-5 w-5" /> Nouvelle commande
                </Button>
              </DialogTrigger>
              <DialogContent className="h-screen max-w-none w-screen m-0 rounded-none border-none bg-card p-0 flex flex-col overflow-hidden">
                <DialogHeader className="px-6 py-4 border-b border-border flex flex-row items-center justify-between">
                  <DialogTitle className="text-xl font-serif font-bold text-foreground">Nouvelle commande</DialogTitle>
                  <Button variant="ghost" size="sm" onClick={() => setOpen(false)} className="text-muted-foreground">
                    <X className="h-6 w-6" />
                  </Button>
                </DialogHeader>
                <div className="flex flex-1 overflow-hidden">
                  <div className="flex-1 flex flex-col border-r border-border bg-secondary/10">
                    <div className="p-4 border-b border-border bg-card">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex flex-wrap gap-2 overflow-x-auto pb-1 max-w-[70%]">
                          <Button type="button" variant={selectedCategory === "all" ? "default" : "outline"} size="sm" onClick={() => setSelectedCategory("all")} className={selectedCategory === "all" ? "bg-primary text-primary-foreground" : "border-border text-foreground"} disabled={isSubmitting}>Toutes</Button>
                          {(menuCategories || []).map((c: { id: string; name: string }) => (
                            <Button key={c.id} type="button" variant={selectedCategory === c.id ? "default" : "outline"} size="sm" onClick={() => setSelectedCategory(c.id)} className={selectedCategory === c.id ? "bg-primary text-primary-foreground" : "border-border text-foreground"} disabled={isSubmitting}>{c.name}</Button>
                          ))}
                        </div>
                        <div className="flex-1 max-w-[250px]">
                          <Input placeholder="Rechercher un article..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="border-border bg-secondary text-foreground h-9" disabled={isSubmitting} />
                        </div>
                      </div>
                    </div>
                    <ScrollArea className="flex-1 p-4">
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                        {filteredMenu.map((m: { id: string; name: string; price: number; requires_kitchen_order: boolean }) => {
                          const displayPrice = (isPrivileged && privilegedPrices[m.id] !== undefined) 
                            ? privilegedPrices[m.id] 
                            : m.price;
                          const hasCustomPrice = isPrivileged && privilegedPrices[m.id] !== undefined;

                          return (
                            <Card key={m.id} className={`cursor-pointer border-border bg-card hover:border-primary/50 hover:shadow-md transition-all h-full ${m.requires_kitchen_order ? "border-l-4 border-l-amber-500" : ""} ${hasCustomPrice ? "ring-1 ring-primary/30" : ""}`} onClick={() => addToCart(m)}>
                              <CardContent className="p-3 flex flex-col h-full justify-between">
                                <div className="flex justify-between items-start gap-2 mb-2">
                                  <p className="text-sm font-medium text-foreground line-clamp-2">{m.name}</p>
                                  {m.requires_kitchen_order && <ChefHat className="h-3 w-3 text-amber-500 shrink-0" />}
                                </div>
                                <div className="flex flex-col">
                                  {hasCustomPrice && <span className="text-[10px] text-muted-foreground line-through">{Number(m.price).toLocaleString()}</span>}
                                  <p className="text-sm font-bold text-primary">{Number(displayPrice).toLocaleString()} CDF</p>
                                </div>
                              </CardContent>
                            </Card>
                          )
                        })}
                      </div>
                    </ScrollArea>
                  </div>
                  <div className="w-[350px] md:w-[400px] flex flex-col bg-card shadow-xl">
                    <div className="p-4 border-b border-border space-y-4">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1.5">
                          <Label className="text-xs text-muted-foreground uppercase tracking-wider">Type</Label>
                          <Select value={orderType} onValueChange={setOrderType} disabled={isSubmitting}>
                            <SelectTrigger className="border-border bg-secondary text-foreground h-9"><SelectValue /></SelectTrigger>
                            <SelectContent className="border-border bg-card text-card-foreground">
                              <SelectItem value="dine_in">Sur place</SelectItem>
                              <SelectItem value="takeaway">A emporter</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <Label className="text-xs text-muted-foreground uppercase tracking-wider">Table</Label>
                          <Select value={tableId} onValueChange={setTableId} disabled={isSubmitting}>
                            <SelectTrigger className="border-border bg-secondary text-foreground h-9"><SelectValue placeholder="Optionnel" /></SelectTrigger>
                            <SelectContent className="border-border bg-card text-card-foreground">
                              {(tables || []).filter((t: { status: string }) => t.status === "available").map((t: { id: string; table_number: string }) => (
                                <SelectItem key={t.id} value={t.id}>Table {t.table_number}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Label className="text-xs text-muted-foreground uppercase tracking-wider">Serveuse *</Label>
                        <Select value={selectedOrderWaiter} onValueChange={setSelectedOrderWaiter} disabled={isSubmitting}>
                          <SelectTrigger className="border-border bg-secondary text-foreground h-9"><SelectValue placeholder="Sélectionner serveuse" /></SelectTrigger>
                          <SelectContent className="border-border bg-card text-card-foreground">
                            {(waiters || []).map((w: { id: string; full_name: string }) => (
                              <SelectItem key={w.id} value={w.id}>{w.full_name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Label className="text-xs text-muted-foreground uppercase tracking-wider">Client / Notes / Rabais</Label>
                        
                        <div className="flex items-center gap-2 mb-2">
                          <input 
                            type="checkbox" 
                            id="isPrivileged" 
                            checked={isPrivileged} 
                            onChange={(e) => setIsPrivileged(e.target.checked)}
                            className="h-4 w-4 rounded border-border bg-secondary text-primary focus:ring-primary"
                          />
                          <Label htmlFor="isPrivileged" className="text-xs text-foreground cursor-pointer">Client Privilégié</Label>
                        </div>

                        {isPrivileged ? (
                          <Select value={privilegedClientId} onValueChange={setPrivilegedClientId} disabled={isSubmitting}>
                            <SelectTrigger className="border-border bg-secondary text-foreground h-9 mb-2"><SelectValue placeholder="Choisir un client" /></SelectTrigger>
                            <SelectContent className="border-border bg-card text-card-foreground">
                              {(privilegedClients || []).map((c: any) => (
                                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Nom du client..." className="border-border bg-secondary text-foreground h-9 mb-2" disabled={isSubmitting} />
                        )}
                        
                        <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes..." className="border-border bg-secondary text-foreground h-9 mb-2" disabled={isSubmitting} />
                        <Input value={discount} onChange={(e) => setDiscount(e.target.value)} type="number" placeholder="Rabais (CDF)" className="border-border bg-secondary text-foreground h-9" disabled={isSubmitting} />
                      </div>
                    </div>
                    <div className="flex-1 flex flex-col overflow-hidden">
                      <div className="p-4 bg-secondary/20 flex items-center justify-between border-b border-border">
                        <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                          <ShoppingCart className="h-4 w-4" />
                          Panier ({cart.reduce((s, c) => s + c.quantity, 0)})
                        </h3>
                        {cart.length > 0 && (
                          <Button variant="ghost" size="sm" onClick={() => setCart([])} className="h-7 text-xs text-destructive hover:bg-destructive/10" disabled={isSubmitting}>Vider</Button>
                        )}
                      </div>
                      <ScrollArea className="flex-1 p-0">
                        {cart.length > 0 ? (
                          <div className="divide-y divide-border">
                            {cart.map((c) => {
                              const menuItem = (menuItems || []).find((m: any) => m.id === c.menuItemId)
                              return (
                                <div key={c.menuItemId} className={`p-4 flex flex-col gap-2 ${menuItem?.requires_kitchen_order ? "bg-amber-500/5" : ""}`}>
                                  <div className="flex justify-between items-start">
                                    <div className="flex items-center gap-2">
                                      <span className="text-sm font-medium text-foreground">{c.itemName}</span>
                                      {menuItem?.requires_kitchen_order && <Badge variant="outline" className="text-[10px] h-4 border-amber-500 text-amber-500 px-1 py-0">Cuisine</Badge>}
                                    </div>
                                    <span className="text-sm font-bold text-primary">{(c.quantity * c.unitPrice).toLocaleString()}</span>
                                  </div>
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs text-muted-foreground">{c.unitPrice.toLocaleString()} / unité</span>
                                    <div className="flex items-center gap-1">
                                      <Button type="button" variant="outline" size="sm" onClick={() => updateQty(c.menuItemId, -1)} className="h-8 w-8 p-0 border-border text-foreground" disabled={isSubmitting}><Minus className="h-4 w-4" /></Button>
                                      <span className="w-8 text-center text-sm font-bold text-foreground">{c.quantity}</span>
                                      <Button type="button" variant="outline" size="sm" onClick={() => updateQty(c.menuItemId, 1)} className="h-8 w-8 p-0 border-border text-foreground" disabled={isSubmitting}><Plus className="h-4 w-4" /></Button>
                                    </div>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        ) : (
                          <div className="h-full flex flex-col items-center justify-center text-muted-foreground p-8 text-center">
                            <ShoppingCart className="h-12 w-12 mb-2 opacity-20" />
                            <p className="text-sm">Votre panier est vide</p>
                          </div>
                        )}
                      </ScrollArea>
                    </div>
                    <div className="p-6 border-t border-border bg-card shadow-[0_-4px_10px_rgba(0,0,0,0.05)]">
                      <div className="flex justify-between items-center mb-1 text-sm">
                        <span className="text-muted-foreground">Sous-total</span>
                        <span className="font-medium text-foreground">{cartSubtotal.toLocaleString()} CDF</span>
                      </div>
                      {cartDiscount > 0 && (
                        <div className="flex justify-between items-center mb-1 text-sm text-green-500">
                          <span>Rabais</span>
                          <span className="font-medium">-{cartDiscount.toLocaleString()} CDF</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center mb-4">
                        <span className="text-muted-foreground">Total à payer</span>
                        <span className="text-2xl font-bold text-primary">{cartTotal.toLocaleString()} CDF</span>
                      </div>
                      <form onSubmit={handleCreateOrder}>
                        <Button type="submit" className="w-full h-12 text-lg bg-primary text-primary-foreground hover:bg-primary/90" disabled={cart.length === 0 || isSubmitting}>
                          {isSubmitting ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Traitement...</> : "Valider la commande"}
                        </Button>
                      </form>
                    </div>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>
      {!selectedPos ? (
        <Card className="flex-1 border-border bg-card">
          <CardContent className="flex h-full items-center justify-center text-muted-foreground">Selectionnez un point de vente pour voir les commandes</CardContent>
        </Card>
      ) : (
        <div className="flex flex-1 gap-4 overflow-hidden">
          <div className="flex w-48 flex-col gap-2">
            <div className="mb-4">
              <Button variant="outline" onClick={exportToExcel} className="w-full mb-3 border-border text-foreground hover:bg-secondary h-8 text-xs"><Download className="mr-2 h-3 w-3" /> Exporter Excel</Button>
              <Label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Rechercher</Label>
              <Input placeholder="N° commande, client..." value={listSearchQuery} onChange={(e) => setListSearchQuery(e.target.value)} className="h-10 border-border bg-secondary text-xs text-foreground mb-3" />
              <Label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Date</Label>
              <div className="flex gap-1 mb-3">
                <Input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} className="h-10 border-border bg-secondary text-xs text-foreground flex-1" />
                <Button variant="outline" size="sm" onClick={() => setFilterDate("")} className="h-10 border-border text-[10px] px-2">Toutes</Button>
              </div>
              <Label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Serveuse</Label>
              <Select value={filterWaiterId} onValueChange={setFilterWaiterId} disabled={isSubmitting}>
                <SelectTrigger className="h-10 border-border bg-secondary text-xs text-foreground"><SelectValue placeholder="Toutes" /></SelectTrigger>
                <SelectContent className="border-border bg-card text-card-foreground">
                  <SelectItem value="all">Toutes</SelectItem>
                  {(waiters || []).map((w: { id: string; full_name: string }) => <SelectItem key={w.id} value={w.id}>{w.full_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {statusTabs.map((tab) => {
              const count = tab === "all" ? ordersList.filter((o: OrderType) => o.status !== "cancelled").length : countByStatus(tab)
              const config = tab !== "all" ? statusConfig[tab] : null
              return (
                <Button key={tab} variant={activeTab === tab ? "default" : "ghost"} onClick={() => setActiveTab(tab)} className={`h-14 justify-start gap-3 ${activeTab === tab ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary"}`} disabled={isSubmitting}>
                  {config && <span className={config.color}>{config.icon}</span>}
                  <span className="flex-1 text-left">{statusTabLabels[tab]}</span>
                  <Badge variant="secondary" className="ml-auto">{count}</Badge>
                </Button>
              )
            })}
          </div>
          <div className="flex-1 overflow-y-auto">
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-3 2xl:grid-cols-4">
              {filteredOrders.map((order: OrderType) => {
                const config = statusConfig[order.status] || statusConfig.received
                return (
                  <Card key={order.id} className={`cursor-pointer border-2 transition-all hover:shadow-lg ${config.bgColor} ${selectedOrder?.id === order.id ? "ring-2 ring-primary" : ""}`} onClick={() => setSelectedOrder(order)}>
                    <CardContent className="p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-lg font-bold text-foreground">{order.order_number}</span>
                        <Badge className={`${config.bgColor} ${config.color} border`}>{config.icon}<span className="ml-1">{config.label}</span></Badge>
                      </div>
                      <div className="mb-3 flex flex-wrap gap-2 text-sm text-muted-foreground">
                        {order.table_number && <Badge variant="secondary" className="border-border">Table {order.table_number}</Badge>}
                        {order.waiter_name && <Badge variant="outline" className="border-primary/30 text-primary/80">{order.waiter_name}</Badge>}
                        <Badge variant="outline" className="border-border">{order.order_type === "dine_in" ? "Sur place" : "A emporter"}</Badge>
                      </div>
                      {order.client_name && <p className="mb-2 text-sm text-muted-foreground">{order.client_name}</p>}
                      <div className="mb-3 space-y-1">
                        {(order.items || []).slice(0, 3).map((item) => <div key={item.id} className="flex justify-between text-sm"><span className="text-muted-foreground">{item.quantity}x {item.item_name}</span></div>)}
                        {(order.items || []).length > 3 && <p className="text-xs text-muted-foreground">+{(order.items || []).length - 3} autres articles</p>}
                      </div>
                      <div className="mb-3 border-t border-border/50 pt-2"><p className="text-right text-xl font-bold text-primary">{Number(order.total).toLocaleString()} CDF</p></div>
                      <p className="mt-2 text-center text-xs text-muted-foreground">{new Date(order.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</p>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
            {filteredOrders.length === 0 && <div className="flex h-64 items-center justify-center text-muted-foreground">Aucune commande dans cette categorie</div>}
          </div>
          {selectedOrder && (
            <Card className="w-80 flex-shrink-0 border-border bg-card">
              <CardContent className="flex h-full flex-col p-4">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-xl font-bold text-foreground">{selectedOrder.order_number}</h3>
                  <Button variant="ghost" size="icon" onClick={() => setSelectedOrder(null)} disabled={isSubmitting}><X className="h-5 w-5" /></Button>
                </div>
                {(() => {
                  const sc = statusConfig[selectedOrder.status] || statusConfig.received
                  return <Badge className={`mb-4 w-fit ${sc.bgColor} ${sc.color} border`}>{sc.icon}<span className="ml-1">{sc.label}</span></Badge>
                })()}
                <div className="mb-4 space-y-1 text-sm text-muted-foreground">
                  {selectedOrder.waiter_name && <p>Serveuse: <span className="text-primary font-medium">{selectedOrder.waiter_name}</span></p>}
                  {selectedOrder.table_number && <p>Table {selectedOrder.table_number}</p>}
                  <p>{selectedOrder.order_type === "dine_in" ? "Sur place" : "A emporter"}</p>
                  {selectedOrder.client_name && <p>Client: {selectedOrder.client_name}</p>}
                  <p>{new Date(selectedOrder.created_at).toLocaleString("fr-FR")}</p>
                </div>
                <div className="mb-4 flex-1 overflow-y-auto">
                  <h4 className="mb-2 font-semibold text-foreground">Articles</h4>
                  {(selectedOrder.items || []).map((item) => (
                    <div key={item.id} className="flex justify-between border-b border-border/50 py-2 text-sm">
                      <span className="text-foreground">{item.quantity}x {item.item_name}</span>
                      <span className="text-primary">{Number(item.total).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
                <div className="mb-4 border-t border-border pt-3">
                  <p className="text-right text-2xl font-bold text-primary">{Number(selectedOrder.total).toLocaleString()} CDF</p>
                </div>
                <div className="space-y-2">
                  {selectedOrder.status === "received" && <Button size="lg" variant="outline" className="h-12 w-full border-border text-foreground" disabled={isSubmitting} onClick={() => startEditingOrder(selectedOrder)}><Edit2 className="mr-2 h-5 w-5" /> Modifier articles</Button>}
                  {selectedOrder.status === "received" && <Button size="lg" variant="outline" className="h-12 w-full border-primary text-primary hover:bg-primary/10" disabled={isSubmitting} onClick={() => startPayment({ id: selectedOrder.id, total: Number(selectedOrder.total), order_number: selectedOrder.order_number, waiter_id: selectedOrder.waiter_id })}><CreditCard className="mr-2 h-5 w-5" /> Payer</Button>}
                  {selectedOrder.status === "closed" && <Button size="lg" variant="outline" className="h-12 w-full border-border text-foreground hover:bg-secondary" disabled={isSubmitting} onClick={() => handlePrintOrderReceipt(selectedOrder.id)}><Printer className="mr-2 h-5 w-5" /> Imprimer facture</Button>}
                  {selectedOrder.status === "received" && <Button size="lg" variant="ghost" className="h-12 w-full text-destructive hover:bg-destructive/10" disabled={isSubmitting} onClick={() => { setCancellingOrder({ id: selectedOrder.id, order_number: selectedOrder.order_number }); setCancelReason("") }}><X className="mr-2 h-5 w-5" /> Annuler</Button>}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Modals */}
      <Dialog open={!!editingOrder} onOpenChange={(open) => { if (!open) { setEditingOrder(null); setEditCart([]); setEditSearchQuery("") } }}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto border-border bg-card text-card-foreground">
          <DialogHeader><DialogTitle className="text-card-foreground">Modifier la commande</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-4">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <Label className="text-card-foreground">Ajouter des articles</Label>
                <div className="relative w-64">
                  <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="Rechercher..." value={editSearchQuery} onChange={(e) => setEditSearchQuery(e.target.value)} className="h-9 border-border bg-secondary pl-8 text-foreground" disabled={isSubmitting} />
                </div>
              </div>
              <div className="grid max-h-48 grid-cols-3 gap-2 overflow-y-auto">
                {(menuItems || []).filter((m: any) => m.is_available && m.name.toLowerCase().includes(editSearchQuery.toLowerCase())).map((m: any) => (
                  <Button key={m.id} type="button" variant="outline" onClick={() => addToEditCart(m)} className="h-14 flex-col justify-center border-border text-foreground hover:bg-primary/10" disabled={isSubmitting}><span className="truncate text-sm">{m.name}</span><span className="text-xs text-primary">{Number(m.price).toLocaleString()}</span></Button>
                ))}
              </div>
            </div>
            {editCart.length > 0 && (
              <Card className="border-border bg-secondary">
                <CardContent className="p-3">
                  <Label className="mb-2 block text-card-foreground">Articles de la commande</Label>
                  {editCart.map((c) => (
                    <div key={c.menuItemId} className="flex items-center justify-between py-2">
                      <span className="font-medium text-foreground">{c.itemName}</span>
                      <div className="flex items-center gap-3">
                        <Button type="button" variant="outline" size="icon" onClick={() => updateEditQty(c.menuItemId, -1)} className="h-8 w-8 border-border" disabled={isSubmitting}><Minus className="h-4 w-4" /></Button>
                        <span className="w-8 text-center text-lg font-bold text-foreground">{c.quantity}</span>
                        <Button type="button" variant="outline" size="icon" onClick={() => updateEditQty(c.menuItemId, 1)} className="h-8 w-8 border-border" disabled={isSubmitting}><Plus className="h-4 w-4" /></Button>
                        <span className="w-24 text-right font-medium text-primary">{(c.quantity * c.unitPrice).toLocaleString()}</span>
                      </div>
                    </div>
                  ))}
                  <div className="mt-3 border-t border-border pt-3 text-right text-xl font-bold text-primary">Total: {editCartTotal.toLocaleString()} CDF</div>
                </CardContent>
              </Card>
            )}
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => { setEditingOrder(null); setEditCart([]) }} className="h-12 flex-1 border-border text-foreground" disabled={isSubmitting}>Annuler</Button>
              <Button onClick={handleSaveOrderItems} className="h-12 flex-1 bg-primary text-primary-foreground" disabled={editCart.length === 0 || isSubmitting}>{isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Check className="mr-2 h-4 w-4" />}Sauvegarder</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!payingOrder} onOpenChange={(open) => { if (!open) { setPayingOrder(null); setAmountCash(""); setAmountMobile(""); setAmountCard("") } }}>
        <DialogContent className="border-border bg-card text-card-foreground">
          <DialogHeader><DialogTitle className="text-xl text-card-foreground">Paiement - {payingOrder?.order_number}</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="rounded-lg bg-primary/10 p-4 text-center"><p className="text-sm text-muted-foreground">Total a payer</p><p className="text-3xl font-bold text-primary">{payingOrder?.total.toLocaleString()} CDF</p></div>
            <div className="flex flex-col gap-2">
              <Label className="text-card-foreground">Serveur(se)</Label>
              <Select value={selectedWaiter} onValueChange={setSelectedWaiter} disabled={isSubmitting}>
                <SelectTrigger className="h-12 border-border bg-secondary text-foreground"><SelectValue placeholder="Assigner un serveur" /></SelectTrigger>
                <SelectContent className="border-border bg-card text-card-foreground">{(waiters || []).map((w: any) => <SelectItem key={w.id} value={w.id}>{w.full_name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label className="text-card-foreground">Mode de paiement</Label>
              <div className="grid grid-cols-4 gap-2">
                {[{ value: "cash", label: "Especes" }, { value: "mobile_money", label: "Mobile" }, { value: "card", label: "Carte" }, { value: "mixed", label: "Mixte" }].map((method) => (
                  <Button key={method.value} type="button" variant={paymentMethod === method.value ? "default" : "outline"} className={`h-12 ${paymentMethod === method.value ? "bg-primary text-primary-foreground" : "border-border text-foreground"}`} disabled={isSubmitting} onClick={() => setPaymentMethod(method.value)}>{method.label}</Button>
                ))}
              </div>
            </div>
            {(paymentMethod === "cash" || paymentMethod === "mixed") && <div className="flex flex-col gap-2"><Label className="text-card-foreground">Montant Especes (CDF)</Label><Input type="number" value={amountCash} onChange={(e) => setAmountCash(e.target.value)} className="h-12 border-border bg-secondary text-lg text-foreground" disabled={isSubmitting} /></div>}
            {(paymentMethod === "mobile_money" || paymentMethod === "mixed") && <div className="flex flex-col gap-2"><Label className="text-card-foreground">Montant Mobile Money (CDF)</Label><Input type="number" value={amountMobile} onChange={(e) => setAmountMobile(e.target.value)} className="h-12 border-border bg-secondary text-lg text-foreground" disabled={isSubmitting} /></div>}
            {(paymentMethod === "card" || paymentMethod === "mixed") && <div className="flex flex-col gap-2"><Label className="text-card-foreground">Montant Carte (CDF)</Label><Input type="number" value={amountCard} onChange={(e) => setAmountCard(e.target.value)} className="h-12 border-border bg-secondary text-lg text-foreground" disabled={isSubmitting} /></div>}
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setPayingOrder(null)} className="h-14 flex-1 border-border text-foreground" disabled={isSubmitting}>Annuler</Button>
              <Button onClick={handlePayment} className="h-14 flex-1 bg-primary text-lg text-primary-foreground" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="mr-2 h-5 w-5 animate-spin mr-2" /> : <Printer className="mr-2 h-5 w-5" />}Payer + Imprimer</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!cancellingOrder} onOpenChange={(open) => { if (!open) { setCancellingOrder(null); setCancelReason("") } }}>
        <DialogContent className="border-border bg-card text-card-foreground">
          <DialogHeader><DialogTitle className="text-xl text-card-foreground">Annuler la commande - {cancellingOrder?.order_number}</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="rounded-lg bg-destructive/10 p-4"><p className="text-sm text-destructive">Attention: Cette action est irreversible. La commande sera marquee comme annulee.</p></div>
            <div className="flex flex-col gap-2"><Label className="text-card-foreground">Motif d&apos;annulation *</Label><Textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Expliquez pourquoi cette commande est annulee..." className="min-h-[100px] border-border bg-secondary text-foreground" disabled={isSubmitting} /></div>
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => { setCancellingOrder(null); setCancelReason("") }} className="h-12 flex-1 border-border text-foreground" disabled={isSubmitting}>Retour</Button>
              <Button onClick={handleCancelOrder} disabled={isCancelling || !cancelReason.trim() || isSubmitting} className="h-12 flex-1 bg-destructive text-destructive-foreground hover:bg-destructive/90">{isCancelling ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Annulation...</> : <><X className="mr-2 h-5 w-5" /> Confirmer l&apos;annulation</>}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
