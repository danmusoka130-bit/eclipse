"use client"

import { useState, useEffect } from "react"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "sonner"
import { Receipt, CreditCard, Printer, ArrowDownCircle, Plus, ShoppingCart, Minus, X, Loader2, ChefHat, AlertTriangle, Unlock, FileText } from "lucide-react"
import { generateThermalReceipt, generateOrderReceipt, generateKitchenReceipt, openPrintWindow } from "@/lib/pdf-generator"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Alert, AlertDescription } from "@/components/ui/alert"
import * as XLSX from "xlsx"

const fetcher = (url: string) => fetch(url).then((r) => r.json())

interface CartItem {
  menuItemId: string
  itemName: string
  unitPrice: number
  quantity: number
  optionsTotal: number
}

interface OrderType {
  id: string
  order_number: string
  status: string
  total: number
  table_number: string
  order_type: string
  client_name: string
  waiter_id?: string
  waiter_name?: string
  created_at: string
  items: { id: string; menu_item_id: string; item_name: string; quantity: number; unit_price: number; total: number; options_total: number }[]
}

export default function PosBillingPage() {
  const { data: session } = useSWR("/api/auth/session", fetcher)
  const { data: locations } = useSWR("/api/pos-locations", fetcher)
  const { data: waiters } = useSWR("/api/users?role=waiter,cashier", fetcher)
  const [posId, setPosId] = useState("")
  const [filterDate, setFilterDate] = useState(() => new Date().toISOString().split("T")[0])

  useEffect(() => {
    if (session?.user?.point_of_sale_id) setPosId(session.user.point_of_sale_id)
    else if (locations?.length === 1) setPosId(locations[0].id)
  }, [session, locations])

  const ordersUrl = posId ? `/api/pos/orders?posId=${posId}${filterDate ? `&date=${filterDate}` : ""}` : null
  const { data: orders, mutate: mutateOrders } = useSWR(ordersUrl, fetcher)
  const { data: payments, mutate: mutatePayments } = useSWR(posId ? `/api/pos/payments?posId=${posId}` : null, fetcher)
  const { data: settings } = useSWR("/api/settings")
  
  const { data: menuItems } = useSWR(posId ? `/api/pos/menu?posId=${posId}` : null, fetcher)
  const { data: menuCategories } = useSWR(posId ? `/api/pos/menu-categories?posId=${posId}` : null, fetcher)
  const { data: tables } = useSWR(posId ? `/api/pos/tables?posId=${posId}` : null, fetcher)

  // Order creation state
  const [showOrderModal, setShowOrderModal] = useState(false)
  const [cart, setCart] = useState<CartItem[]>([])
  const [tableId, setTableId] = useState("")
  const [orderType, setOrderType] = useState("dine_in")
  const [clientName, setClientName] = useState("")
  const [notes, setNotes] = useState("")
  const [selectedOrderWaiter, setSelectedOrderWaiter] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [orderSearchQuery, setOrderSearchQuery] = useState("")

  // Multi-invoice: track multiple orders being paid simultaneously
  const [payingOrders, setPayingOrders] = useState<Map<string, { id: string; total: number; order_number: string; table_number?: string; client_name?: string; waiter_id?: string }>>(new Map())
  const [activePayId, setActivePayId] = useState<string | null>(null)
  const [paymentMethod, setPaymentMethod] = useState("cash")
  const [amountCash, setAmountCash] = useState("")
  const [amountMobile, setAmountMobile] = useState("")
  const [amountCard, setAmountCard] = useState("")
  const [selectedWaiter, setSelectedWaiter] = useState("")

  // Withdrawal state
  const [showWithdrawal, setShowWithdrawal] = useState(false)
  const [withdrawalAmount, setWithdrawalAmount] = useState("")
  const [withdrawalReason, setWithdrawalReason] = useState("")

  // Session report state
  const [showSessionReport, setShowSessionReport] = useState(false)

  const [isSubmitting, setIsSubmitting] = useState(false)

  // Cash Session State
  const { data: cashSessions, mutate: mutateCash } = useSWR(posId ? `/api/pos/cash?posId=${posId}` : null, fetcher)
  const openSession = (cashSessions || []).find((s: { status: string }) => s.status === "open")
  
  // Fetch session items data
  const { data: sessionItemsData } = useSWR(
    openSession ? `/api/reports?type=session_items&sessionId=${openSession.id}` : null,
    fetcher
  )

  const { data: sessionPayments } = useSWR(
    openSession ? `/api/pos/payments?sessionId=${openSession.id}` : null,
    fetcher
  )

  const handleExportExcel = () => {
    if (!sessionItemsData?.products || sessionItemsData.products.length === 0) {
      toast.error("Aucune donnée à exporter")
      return
    }

    const data = sessionItemsData.products.map((item: any) => ({
      "Article": item.item_name,
      "Quantité": Number(item.total_qty),
      "Revenu (CDF)": Number(item.total_revenue)
    }))

    const ws = XLSX.utils.json_to_sheet(data)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, "Ventes Session")
    XLSX.writeFile(wb, `rapport_ventes_session_${new Date().toISOString().split('T')[0]}.xlsx`)
    toast.success("Rapport exporté avec succès")
  }

  const [openingCashModal, setOpeningCashModal] = useState(false)
  const [openingAmount, setOpeningAmount] = useState("")

  useEffect(() => {
    if (posId && cashSessions && Array.isArray(cashSessions) && !openSession) {
      setOpeningCashModal(true)
    } else {
      setOpeningCashModal(false)
    }
  }, [posId, cashSessions, openSession])

  async function handleOpenCashSession() {
    if (!posId) return
    setIsSubmitting(true)
    try {
      const res = await fetch("/api/pos/cash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pointOfSaleId: posId, action: "open", openingAmount: Number(openingAmount) || 0 }),
      })
      if (res.ok) {
        toast.success("Caisse ouverte")
        mutateCash()
        setOpeningCashModal(false)
        setOpeningAmount("")
      } else {
        const d = await res.json()
        toast.error(d.error || "Erreur")
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const isOldSession = openSession && new Date(openSession.opened_at).toDateString() !== new Date().toDateString()

  const unpaidOrders = (orders || []).filter((o: { status: string; order_number: string; client_name?: string }) => {
    const isUnpaid = o.status !== "cancelled" && o.status !== "delivered" && o.status !== "credit" && o.status !== "closed"
    const matchesSearch = o.order_number.toLowerCase().includes(orderSearchQuery.toLowerCase()) || 
                         (o.client_name || "").toLowerCase().includes(orderSearchQuery.toLowerCase())
    return isUnpaid && matchesSearch
  })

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

  function startPaying(order: { id: string; order_number: string; total: number; table_number?: string; client_name?: string; waiter_id?: string }) {
    setPayingOrders((prev) => new Map(prev).set(order.id, order))
    setActivePayId(order.id)
    setAmountCash(String(order.total))
    setPaymentMethod("cash")
    setSelectedWaiter(order.waiter_id || "")
  }

  function removePaying(orderId: string) {
    setPayingOrders((prev) => {
      const n = new Map(prev)
      n.delete(orderId)
      return n
    })
    if (activePayId === orderId) setActivePayId(payingOrders.size > 1 ? Array.from(payingOrders.keys()).find((k) => k !== orderId) || null : null)
  }

  async function handlePay() {
    if (!activePayId) return
    setIsSubmitting(true)
    try {
      const res = await fetch("/api/pos/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: activePayId,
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
        removePaying(activePayId)
        mutateOrders()
        mutatePayments()
        setAmountCash("")
        setAmountMobile("")
        setAmountCard("")

        // Auto-print thermal receipt
        handlePrintReceipt(payment.id)
      } else {
        const d = await res.json()
        toast.error(d.error || "Erreur")
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  // Cart functions
  function addToCart(item: { id: string; name: string; price: number }) {
    setCart((prev) => {
      const existing = prev.find((c) => c.menuItemId === item.id)
      if (existing) return prev.map((c) => (c.menuItemId === item.id ? { ...c, quantity: c.quantity + 1 } : c))
      return [...prev, { menuItemId: item.id, itemName: item.name, unitPrice: Number(item.price), quantity: 1, optionsTotal: 0 }]
    })
  }

  function updateQty(menuItemId: string, delta: number) {
    setCart((prev) =>
      prev.map((c) => (c.menuItemId === menuItemId ? { ...c, quantity: Math.max(0, c.quantity + delta) } : c)).filter((c) => c.quantity > 0)
    )
  }

  const cartTotal = cart.reduce((sum, c) => sum + c.quantity * c.unitPrice, 0)

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault()
    if (cart.length === 0) { toast.error("Panier vide"); return }
    if (!selectedOrderWaiter) { toast.error("Veuillez sélectionner une serveuse"); return }
    setIsSubmitting(true)
    try {
      const res = await fetch("/api/pos/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          pointOfSaleId: posId, 
          tableId: tableId || null, 
          orderType, 
          items: cart, 
          notes, 
          clientName,
          waiterId: selectedOrderWaiter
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

        // ONLY PRINT AUTOMATICALLY IF THERE ARE KITCHEN ITEMS
        if (kitchenItems.length > 0) {
          // 1. Print order pro-forma for client
          const clientHtml = generateOrderReceipt({
            orderNumber: orderData.order_number,
            date: new Date(orderData.created_at).toLocaleString("fr-FR"),
            items: cart.map(c => ({ name: c.itemName, qty: c.quantity, unitPrice: c.unitPrice, total: c.quantity * c.unitPrice })),
            subtotal: cartTotal,
            taxAmount: 0,
            total: cartTotal,
            waiterName: (waiters || []).find((w: any) => w.id === selectedOrderWaiter)?.full_name || session?.user?.full_name,
            tableName: tableId ? (tables || []).find((t: { id: string }) => t.id === tableId)?.table_number : undefined,
            clientName: clientName || undefined,
            company,
          })
          handlePrint("order", clientHtml, orderData.id)

          // 2. Print kitchen receipt
          const kitchenHtml = generateKitchenReceipt({
            orderNumber: orderData.order_number,
            date: new Date(orderData.created_at).toLocaleString("fr-FR"),
            items: kitchenItems.map(c => ({ name: c.itemName, qty: c.quantity })),
            waiterName: (waiters || []).find((w: any) => w.id === selectedOrderWaiter)?.full_name || session?.user?.full_name,
            tableName: tableId ? (tables || []).find((t: { id: string }) => t.id === tableId)?.table_number : undefined,
            notes: notes || undefined,
            companyName: company.name
          })
          // Open kitchen receipt in a second window after a small delay
          setTimeout(() => handlePrint("kitchen", kitchenHtml, orderData.id), 500)
        }

        mutateOrders()
        setShowOrderModal(false)
        setCart([])
        setTableId("")
        setNotes("")
        setClientName("")
        setSelectedOrderWaiter("")
        setSearchQuery("")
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

  async function handlePrintReceipt(paymentId: string) {
    try {
      const res = await fetch(`/api/pos/payments/${paymentId}`)
      const data = await res.json()
      if (!data.invoice_number) return

      const html = generateThermalReceipt({
        invoiceNumber: data.invoice_number,
        orderNumber: data.order_number,
        date: new Date(data.created_at).toLocaleString("fr-FR"),
        items: (data.items || []).map((i: { item_name: string; quantity: number; unit_price: number; total: number }) => ({
          name: i.item_name, qty: i.quantity, unitPrice: Number(i.unit_price), total: Number(i.total),
        })),
        subtotal: Number(data.subtotal || data.order_total),
        taxAmount: Number(data.tax_amount || 0),
        total: Number(data.order_total),
        totalPaid: Number(data.total_paid),
        change: Number(data.change_amount || 0),
        paymentMethod: data.payment_method,
        waiterName: data.waiter_name || undefined,
        cashierName: data.cashier_name || undefined,
        tableName: data.table_number ? `Table ${data.table_number}` : undefined,
        clientName: data.client_name || undefined,
        company,
      })
      handlePrint("receipt", html, data.order_id)
    } catch {
      toast.error("Erreur impression")
    }
  }

  async function handleWithdrawal() {
    if (!posId || !withdrawalAmount || !withdrawalReason) return
    setIsSubmitting(true)
    try {
      const res = await fetch("/api/pos/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pointOfSaleId: posId, amount: Number(withdrawalAmount), reason: withdrawalReason }),
      })
      if (res.ok) {
        toast.success("Retrait enregistre")
        setShowWithdrawal(false)
        setWithdrawalAmount("")
        setWithdrawalReason("")
      } else {
        const d = await res.json()
        toast.error(d.error || "Erreur")
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const todayPayments = (payments || []).filter((p: { created_at: string }) => {
    const d = new Date(p.created_at)
    const today = new Date()
    return d.toDateString() === today.toDateString()
  })
  const todayTotal = todayPayments.reduce((s: number, p: { total_paid: number }) => s + Number(p.total_paid), 0)

  const activeOrder = activePayId ? payingOrders.get(activePayId) : null

  return (
    <div>
      {/* Old Session Alert */}
      {isOldSession && (
        <Alert className="mb-4 border-amber-500/50 bg-amber-500/10 text-amber-400">
          <AlertTriangle className="h-4 w-4 text-amber-400" />
          <AlertDescription className="text-xs">
            Rappel : Il y a une caisse ouverte depuis le {new Date(openSession.opened_at).toLocaleString("fr-FR")}
          </AlertDescription>
        </Alert>
      )}

      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-serif text-2xl font-bold text-foreground">Facturation</h1>
          <div className="flex items-center gap-4 mt-1">
            {todayTotal > 0 && <p className="text-sm text-muted-foreground">{"Aujourd'hui"}: <span className="font-bold text-primary">{todayTotal.toLocaleString()}</span> CDF</p>}
            <div className="flex items-center gap-2">
              <Label className="text-xs text-muted-foreground">Date:</Label>
              <Input 
                type="date" 
                value={filterDate} 
                onChange={(e) => setFilterDate(e.target.value)} 
                className="h-7 w-32 border-border bg-secondary text-[11px] text-foreground"
              />
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowSessionReport(true)} className="border-border text-foreground" disabled={!openSession}>
            <FileText className="mr-2 h-4 w-4" /> Détails Session
          </Button>

          <Button variant="outline" size="sm" onClick={() => setShowWithdrawal(true)} className="border-border text-foreground" disabled={isSubmitting}>
            <ArrowDownCircle className="mr-2 h-4 w-4" /> Retrait caisse
          </Button>

          <Dialog open={showOrderModal} onOpenChange={(o) => {
            if (o && !openSession) {
              setOpeningCashModal(true)
              return
            }
            setShowOrderModal(o)
          }}>
            <Button size="sm" onClick={() => {
              if (!openSession) {
                setOpeningCashModal(true)
              } else {
                setShowOrderModal(true)
              }
            }} className="bg-primary text-primary-foreground">
              <Plus className="mr-1 h-4 w-4" /> Nouvelle commande
            </Button>
            <DialogContent className="h-screen max-w-none w-screen m-0 rounded-none border-none bg-card p-0 flex flex-col overflow-hidden">
              <DialogHeader className="px-6 py-4 border-b border-border flex flex-row items-center justify-between">
                <DialogTitle className="text-xl font-serif font-bold text-foreground">Nouvelle commande</DialogTitle>
                <Button variant="ghost" size="sm" onClick={() => setShowOrderModal(false)} className="text-muted-foreground">
                  <X className="h-6 w-6" />
                </Button>
              </DialogHeader>
              
              <div className="flex flex-1 overflow-hidden">
                {/* Left side: Menu Selection */}
                <div className="flex-1 flex flex-col border-r border-border bg-secondary/10">
                  <div className="p-4 border-b border-border bg-card">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex flex-wrap gap-2 overflow-x-auto pb-1 max-w-[70%]">
                        <Button 
                          type="button" 
                          variant={selectedCategory === "all" ? "default" : "outline"} 
                          size="sm" 
                          onClick={() => setSelectedCategory("all")}
                          className={selectedCategory === "all" ? "bg-primary text-primary-foreground" : "border-border text-foreground"}
                        >
                          Toutes
                        </Button>
                        {(menuCategories || []).map((c: { id: string; name: string }) => (
                          <Button 
                            key={c.id} 
                            type="button" 
                            variant={selectedCategory === c.id ? "default" : "outline"} 
                            size="sm" 
                            onClick={() => setSelectedCategory(c.id)}
                            className={selectedCategory === c.id ? "bg-primary text-primary-foreground" : "border-border text-foreground"}
                          >
                            {c.name}
                          </Button>
                        ))}
                      </div>
                      <div className="flex-1 max-w-[250px]">
                        <Input 
                          placeholder="Rechercher un article..." 
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="border-border bg-secondary text-foreground h-9" 
                        />
                      </div>
                    </div>
                  </div>
                  
                  <ScrollArea className="flex-1 p-4">
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                      {filteredMenu.map((m: { id: string; name: string; price: number; requires_kitchen_order: boolean }) => (
                        <Card 
                          key={m.id} 
                          className={`cursor-pointer border-border bg-card hover:border-primary/50 hover:shadow-md transition-all h-full ${m.requires_kitchen_order ? "border-l-4 border-l-amber-500" : ""}`}
                          onClick={() => addToCart(m)}
                        >
                          <CardContent className="p-3 flex flex-col h-full justify-between">
                            <div>
                              <div className="flex justify-between items-start gap-2 mb-2">
                                <p className="text-sm font-medium text-foreground line-clamp-2">{m.name}</p>
                                {m.requires_kitchen_order && <ChefHat className="h-3 w-3 text-amber-500 shrink-0" />}
                              </div>
                            </div>
                            <p className="text-sm font-bold text-primary">{Number(m.price).toLocaleString()} CDF</p>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </ScrollArea>
                </div>

                {/* Right side: Order Summary & Actions */}
                <div className="w-[350px] md:w-[400px] flex flex-col bg-card shadow-xl">
                  <div className="p-4 border-b border-border space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="flex flex-col gap-1.5">
                        <Label className="text-xs text-muted-foreground uppercase tracking-wider">Type</Label>
                        <Select value={orderType} onValueChange={setOrderType}>
                          <SelectTrigger className="border-border bg-secondary text-foreground h-9"><SelectValue /></SelectTrigger>
                          <SelectContent className="border-border bg-card text-card-foreground">
                            <SelectItem value="dine_in">Sur place</SelectItem>
                            <SelectItem value="takeaway">A emporter</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Label className="text-xs text-muted-foreground uppercase tracking-wider">Table</Label>
                        <Select value={tableId} onValueChange={setTableId}>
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
                      <Select value={selectedOrderWaiter} onValueChange={setSelectedOrderWaiter}>
                        <SelectTrigger className="border-border bg-secondary text-foreground h-9"><SelectValue placeholder="Sélectionner serveuse" /></SelectTrigger>
                        <SelectContent className="border-border bg-card text-card-foreground">
                          {(waiters || []).map((w: { id: string; full_name: string }) => (
                            <SelectItem key={w.id} value={w.id}>{w.full_name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label className="text-xs text-muted-foreground uppercase tracking-wider">Client / Notes</Label>
                      <Input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Nom du client..." className="border-border bg-secondary text-foreground h-9 mb-2" />
                      <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes sur la commande..." className="border-border bg-secondary text-foreground h-9" />
                    </div>
                  </div>

                  <div className="flex-1 flex flex-col overflow-hidden">
                    <div className="p-4 bg-secondary/20 flex items-center justify-between border-b border-border">
                      <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                        <ShoppingCart className="h-4 w-4" />
                        Panier ({cart.reduce((s, c) => s + c.quantity, 0)})
                      </h3>
                      {cart.length > 0 && (
                        <Button variant="ghost" size="sm" onClick={() => setCart([])} className="h-7 text-xs text-destructive hover:bg-destructive/10" disabled={isSubmitting}>
                          Vider
                        </Button>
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

          {!session?.user?.point_of_sale_id && locations?.length > 1 && (
            <Select value={posId} onValueChange={setPosId}>
              <SelectTrigger className="w-[180px] border-border bg-secondary text-foreground"><SelectValue placeholder="Point de vente" /></SelectTrigger>
              <SelectContent className="border-border bg-card text-card-foreground">
                {(locations || []).map((l: { id: string; name: string }) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {/* Multi-invoice tabs */}
      {payingOrders.size > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {Array.from(payingOrders.entries()).map(([id, order]) => (
            <Button
              key={id}
              variant={activePayId === id ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setActivePayId(id)
                setAmountCash(String(order.total))
              }}
              className={activePayId === id ? "bg-primary text-primary-foreground" : "border-border text-foreground"}
              disabled={isSubmitting}
            >
              {order.order_number}
              <button
                onClick={(e) => { e.stopPropagation(); removePaying(id) }}
                className="ml-2 text-xs opacity-60 hover:opacity-100"
                disabled={isSubmitting}
              >
                x
              </button>
            </Button>
          ))}
        </div>
      )}

      {!posId ? (
        <Card className="border-border bg-card"><CardContent className="py-12 text-center text-muted-foreground">Selectionnez un point de vente</CardContent></Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Left: unpaid orders */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-foreground">
                <Receipt className="h-5 w-5 text-primary" />
                A payer ({unpaidOrders.length})
              </h2>
              <div className="relative w-48">
                <Input 
                  placeholder="Rechercher..." 
                  value={orderSearchQuery}
                  onChange={(e) => setOrderSearchQuery(e.target.value)}
                  className="h-8 border-border bg-secondary text-xs text-foreground"
                />
              </div>
            </div>
            <div className="flex flex-col gap-3">
              {unpaidOrders.map((order: { id: string; order_number: string; total: number; table_number: string; client_name: string; created_by_name: string }) => (
                <Card key={order.id} className={`border-border bg-card transition-colors hover:border-primary/30 ${payingOrders.has(order.id) ? "ring-1 ring-primary" : ""}`}>
                  <CardContent className="flex items-center justify-between p-4">
                    <div>
                      <p className="font-medium text-card-foreground">{order.order_number}</p>
                      <p className="text-xs text-muted-foreground">
                        {order.table_number ? `Table ${order.table_number}` : ""} {order.client_name || ""}
                      </p>
                      {order.created_by_name && <p className="text-xs text-muted-foreground">Serveur(se): {order.created_by_name}</p>}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-lg font-bold text-primary">{Number(order.total).toLocaleString()} CDF</span>
                      <Button
                        size="sm"
                        onClick={() => startPaying(order)}
                        disabled={payingOrders.has(order.id) || isSubmitting}
                        className="bg-primary text-primary-foreground"
                      >
                        <CreditCard className="mr-1 h-4 w-4" /> Payer
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              {unpaidOrders.length === 0 && <p className="text-sm text-muted-foreground">Aucune commande en attente</p>}
            </div>
          </div>

          {/* Right: payment form + recent payments */}
          <div className="flex flex-col gap-6">
            {/* Active payment form */}
            {activeOrder && (
              <Card className="border-primary/30 bg-card">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base text-card-foreground">Paiement - {activeOrder.order_number}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <p className="text-lg font-bold text-primary">Total: {activeOrder.total.toLocaleString()} CDF</p>
                  <div className="flex flex-col gap-2">
                    <Label className="text-card-foreground">Serveur(se)</Label>
                    <Select value={selectedWaiter} onValueChange={setSelectedWaiter} disabled={isSubmitting}>
                      <SelectTrigger className="border-border bg-secondary text-foreground"><SelectValue placeholder="Assigner un serveur" /></SelectTrigger>
                      <SelectContent className="border-border bg-card text-card-foreground">
                        {(waiters || []).map((w: { id: string; full_name: string }) => <SelectItem key={w.id} value={w.id}>{w.full_name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label className="text-card-foreground">Mode</Label>
                    <Select value={paymentMethod} onValueChange={setPaymentMethod} disabled={isSubmitting}>
                      <SelectTrigger className="border-border bg-secondary text-foreground"><SelectValue /></SelectTrigger>
                      <SelectContent className="border-border bg-card text-card-foreground">
                        <SelectItem value="cash">Especes</SelectItem>
                        <SelectItem value="mobile_money">Mobile Money</SelectItem>
                        <SelectItem value="card">Carte</SelectItem>
                        <SelectItem value="mixed">Mixte</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {(paymentMethod === "cash" || paymentMethod === "mixed") && (
                    <div className="flex flex-col gap-2">
                      <Label className="text-card-foreground">Especes</Label>
                      <Input type="number" value={amountCash} onChange={(e) => setAmountCash(e.target.value)} className="border-border bg-secondary text-foreground" disabled={isSubmitting} />
                    </div>
                  )}
                  {(paymentMethod === "mobile_money" || paymentMethod === "mixed") && (
                    <div className="flex flex-col gap-2">
                      <Label className="text-card-foreground">Mobile Money</Label>
                      <Input type="number" value={amountMobile} onChange={(e) => setAmountMobile(e.target.value)} className="border-border bg-secondary text-foreground" disabled={isSubmitting} />
                    </div>
                  )}
                  {(paymentMethod === "card" || paymentMethod === "mixed") && (
                    <div className="flex flex-col gap-2">
                      <Label className="text-card-foreground">Carte</Label>
                      <Input type="number" value={amountCard} onChange={(e) => setAmountCard(e.target.value)} className="border-border bg-secondary text-foreground" disabled={isSubmitting} />
                    </div>
                  )}
                  <Button onClick={handlePay} className="bg-primary text-primary-foreground" disabled={isSubmitting}>
                    {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Traitement...</> : "Confirmer + Imprimer ticket"}
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Recent payments with reprint */}
            <div>
              <h2 className="mb-3 font-serif text-lg font-semibold text-foreground">Paiements recents</h2>
              <Card className="border-border bg-card">
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border">
                          <th className="px-3 py-2 text-left font-medium text-muted-foreground">Facture</th>
                          <th className="px-3 py-2 text-left font-medium text-muted-foreground">Serveur</th>
                          <th className="px-3 py-2 text-left font-medium text-muted-foreground">Mode</th>
                          <th className="px-3 py-2 text-right font-medium text-muted-foreground">Montant</th>
                          <th className="px-3 py-2 text-center font-medium text-muted-foreground">Ticket</th>
                        </tr>
                      </thead>
                      <tbody>
                        {todayPayments.slice(0, 20).map((p: { id: string; invoice_number: string; payment_method: string; total_paid: number; waiter_name: string }) => (
                          <tr key={p.id} className="border-b border-border/50">
                            <td className="px-3 py-2"><Badge variant="outline" className="border-primary/30 text-primary">{p.invoice_number}</Badge></td>
                            <td className="px-3 py-2 text-muted-foreground">{p.waiter_name || "-"}</td>
                            <td className="px-3 py-2 capitalize text-muted-foreground">{p.payment_method}</td>
                            <td className="px-3 py-2 text-right font-medium text-card-foreground">{Number(p.total_paid).toLocaleString()} CDF</td>
                            <td className="px-3 py-2 text-center">
                              <Button variant="ghost" size="sm" onClick={() => handlePrintReceipt(p.id)} className="h-7 w-7 p-0 text-primary" disabled={isSubmitting}>
                                <Printer className="h-4 w-4" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* Cash withdrawal dialog */}
      <Dialog open={showWithdrawal} onOpenChange={setShowWithdrawal}>
        <DialogContent className="border-border bg-card text-card-foreground">
          <DialogHeader><DialogTitle className="text-card-foreground">Retrait de caisse</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label className="text-card-foreground">Montant (CDF)</Label>
              <Input type="number" value={withdrawalAmount} onChange={(e) => setWithdrawalAmount(e.target.value)} className="border-border bg-secondary text-foreground" disabled={isSubmitting} />
            </div>
            <div className="flex flex-col gap-2">
              <Label className="text-card-foreground">Motif</Label>
              <Textarea value={withdrawalReason} onChange={(e) => setWithdrawalReason(e.target.value)} placeholder="Ex: Achat ingredients, fournisseur..." className="border-border bg-secondary text-foreground" disabled={isSubmitting} />
            </div>
            <Button onClick={handleWithdrawal} className="bg-primary text-primary-foreground" disabled={isSubmitting}>
              {isSubmitting ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Traitement...</> : "Confirmer le retrait"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Opening Cash Modal */}
      <Dialog open={openingCashModal} onOpenChange={(o) => { if (!o && !openSession) return; setOpeningCashModal(o) }}>
        <DialogContent className="border-border bg-card text-card-foreground">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-card-foreground">
              <Unlock className="h-5 w-5 text-primary" /> Ouverture de caisse requise
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-4">
            <p className="text-sm text-muted-foreground">
              Vous devez ouvrir une session de caisse avant de pouvoir prendre des commandes.
            </p>
            <div className="flex flex-col gap-2">
              <Label className="text-card-foreground">Fond de caisse initial (CDF)</Label>
              <Input 
                type="number" 
                value={openingAmount} 
                onChange={(e) => setOpeningAmount(e.target.value)} 
                placeholder="0" 
                className="border-border bg-secondary text-foreground" 
                disabled={isSubmitting}
              />
            </div>
            <Button 
              onClick={handleOpenCashSession} 
              className="w-full bg-primary text-primary-foreground"
              disabled={isSubmitting}
            >
              {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Unlock className="mr-2 h-4 w-4" />}
              Ouvrir la caisse
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Session Report Dialog */}
      <Dialog open={showSessionReport} onOpenChange={setShowSessionReport}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-hidden flex flex-col border-border bg-card text-card-foreground">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-card-foreground font-serif">
              <FileText className="h-5 w-5 text-primary" /> 
              Rapport de Ventes - Session en cours
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-hidden flex flex-col gap-4 py-4">
            <div className="grid grid-cols-2 gap-4 text-sm bg-secondary/20 p-3 rounded-md">
              <div>
                <p className="text-muted-foreground uppercase text-[10px] font-bold">Ouverte le</p>
                <p className="font-medium text-foreground">{openSession ? new Date(openSession.opened_at).toLocaleString("fr-FR") : "-"}</p>
              </div>
              <div>
                <p className="text-muted-foreground uppercase text-[10px] font-bold">Ventes totales</p>
                <p className="font-bold text-primary text-lg">{openSession ? Number(openSession.total_sales).toLocaleString() : 0} CDF</p>
              </div>
            </div>
            
            <div className="flex-1 grid md:grid-cols-2 gap-4 overflow-hidden">
              {/* Articles Breakdown */}
              <div className="border border-border rounded-md overflow-hidden flex flex-col">
                <div className="bg-secondary/30 px-4 py-2 border-b border-border">
                  <p className="text-xs font-bold text-muted-foreground uppercase">Articles vendus</p>
                </div>
                <ScrollArea className="flex-1">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-card z-10 border-b border-border shadow-sm">
                      <tr>
                        <th className="px-4 py-2 text-left font-medium text-muted-foreground">Article</th>
                        <th className="px-4 py-2 text-right font-medium text-muted-foreground">Qté</th>
                        <th className="px-4 py-2 text-right font-medium text-muted-foreground">Revenu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {sessionItemsData?.products?.map((item: any, i: number) => (
                        <tr key={i} className="hover:bg-secondary/10 transition-colors">
                          <td className="px-4 py-3 text-card-foreground font-medium">{item.item_name}</td>
                          <td className="px-4 py-3 text-right text-card-foreground font-mono">{Number(item.total_qty).toLocaleString()}</td>
                          <td className="px-4 py-3 text-right text-primary font-bold">{Number(item.total_revenue).toLocaleString()}</td>
                        </tr>
                      ))}
                      {(!sessionItemsData?.products || sessionItemsData.products.length === 0) && (
                        <tr>
                          <td colSpan={3} className="px-4 py-12 text-center text-muted-foreground italic">
                            Aucune vente
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </ScrollArea>
              </div>

              {/* Payments Breakdown */}
              <div className="border border-border rounded-md overflow-hidden flex flex-col">
                <div className="bg-secondary/30 px-4 py-2 border-b border-border">
                  <p className="text-xs font-bold text-muted-foreground uppercase">Paiements de la session</p>
                </div>
                <ScrollArea className="flex-1">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-card z-10 border-b border-border shadow-sm">
                      <tr>
                        <th className="px-4 py-2 text-left font-medium text-muted-foreground">Facture</th>
                        <th className="px-4 py-2 text-right font-medium text-muted-foreground">Montant</th>
                        <th className="px-4 py-2 text-center font-medium text-muted-foreground">Mode</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {sessionPayments?.map((p: any, i: number) => (
                        <tr key={i} className="hover:bg-secondary/10 transition-colors">
                          <td className="px-4 py-3 text-[10px] font-mono text-card-foreground">{p.invoice_number}</td>
                          <td className="px-4 py-3 text-right text-card-foreground font-bold">{Number(p.total_paid).toLocaleString()}</td>
                          <td className="px-4 py-3 text-center">
                            <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 border-primary/20 capitalize">
                              {p.payment_method.replace('_', ' ')}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                      {(!sessionPayments || sessionPayments.length === 0) && (
                        <tr>
                          <td colSpan={3} className="px-4 py-12 text-center text-muted-foreground italic">
                            Aucun paiement
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </ScrollArea>
              </div>
            </div>
          </div>
          <div className="flex justify-between items-center pt-2 border-t border-border mt-2">
            <Button 
              onClick={handleExportExcel} 
              className="bg-green-600 text-white hover:bg-green-700"
              disabled={!sessionItemsData?.products || sessionItemsData.products.length === 0}
            >
              <FileText className="mr-2 h-4 w-4" /> Exporter Excel
            </Button>
            <Button onClick={() => setShowSessionReport(false)} className="bg-secondary text-foreground hover:bg-secondary/80">
              Fermer
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
