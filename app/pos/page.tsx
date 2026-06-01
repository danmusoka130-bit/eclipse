"use client"

import React, { useState, useEffect } from "react"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { toast } from "sonner"
import { Plus, ShoppingCart, Minus, CreditCard, Edit2, Check, Lock, Clock, ChefHat, CheckCircle, Truck, X, RefreshCw, Printer, Receipt, Loader2, AlertTriangle, Unlock, Search, Ban, LayoutGrid, List, ArrowLeft, MoreVertical } from "lucide-react"
import { generateThermalReceipt, generateOrderReceipt, generateKitchenReceipt, openPrintWindow } from "@/lib/pdf-generator"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { useIsMobile } from "@/hooks/use-mobile"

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
  waiter_id: string
  waiter_name: string
  created_at: string
  items: { id: string; menu_item_id: string; item_name: string; quantity: number; unit_price: number; total: number; options_total: number }[]
}

const statusConfig: Record<string, { label: string; color: string; bgColor: string; icon: React.ReactNode }> = {
  received: { label: "En cours", color: "text-blue-400", bgColor: "bg-blue-500/20 border-blue-500/30", icon: <Clock className="h-4 w-4" /> },
  cancelled: { label: "Annulee", color: "text-red-400", bgColor: "bg-red-500/20 border-red-500/30", icon: <X className="h-4 w-4" /> },
  closed: { label: "Cloturee", color: "text-violet-400", bgColor: "bg-violet-500/20 border-violet-500/30", icon: <Lock className="h-4 w-4" /> },
  credit: { label: "A credit", color: "text-orange-400", bgColor: "bg-orange-500/20 border-orange-500/30", icon: <CreditCard className="h-4 w-4" /> },
}

const statusTabs = ["all", "received", "credit", "closed"]

export default function PosOrdersPage() {
  const { data: session } = useSWR("/api/auth/session", fetcher)
  const { data: locations } = useSWR("/api/pos-locations", fetcher)
  const { data: waiters } = useSWR("/api/users?role=waiter,cashier", fetcher)
  const { data: settings } = useSWR("/api/settings", fetcher)
  const [posId, setPosId] = useState("")
  const [filterWaiterId, setFilterWaiterId] = useState("all")
  const [filterDate, setFilterDate] = useState(() => new Date().toISOString().split("T")[0])

  useEffect(() => {
    if (session?.user?.point_of_sale_id) {
      setPosId(session.user.point_of_sale_id)
    } else if (locations?.length === 1) {
      setPosId(locations[0].id)
    }

    if (session?.user?.role === "waiter") {
      setFilterWaiterId(session.user.id)
      setSelectedOrderWaiter(session.user.id)
    }
  }, [session, locations])

  // Cash Session State
  const { data: cashSessions, mutate: mutateCash } = useSWR(posId ? `/api/pos/cash?posId=${posId}` : null, fetcher)
  const openSessions = (cashSessions || []).filter((s: { status: string }) => s.status === "open")
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)
  
  // La session active est soit celle sélectionnée manuellement, soit la première disponible
  const openSession = openSessions.find((s: { id: string }) => s.id === selectedSessionId) || openSessions[0]

  const { data: menuItems } = useSWR(posId ? `/api/pos/menu?posId=${posId}` : null, fetcher)
  const { data: menuCategories } = useSWR(posId ? `/api/pos/menu-categories?posId=${posId}` : null, fetcher)
  const { data: privilegedClients } = useSWR("/api/admin/privileged-clients", fetcher)
  
  const ordersUrl = posId ? `/api/pos/orders?posId=${posId}${openSession?.id ? `&sessionId=${openSession.id}` : ""}${filterWaiterId !== "all" ? `&waiterId=${filterWaiterId}` : ""}${filterDate ? `&date=${filterDate}` : ""}` : null
  const { data: orders, mutate } = useSWR(ordersUrl, fetcher, { refreshInterval: 10000 })
  const { data: tables } = useSWR(posId ? `/api/pos/tables?posId=${posId}` : null, fetcher)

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

          // Update existing cart items prices immediately
          setCart(prev => prev.map(item => {
            const customPrice = prices[item.menuItemId]
            if (customPrice !== undefined) {
              return { ...item, unitPrice: customPrice }
            } else {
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
  const [selectedCategory, setSelectedCategory] = useState("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [editSearchQuery, setEditSearchQuery] = useState("")
  const [activeTab, setActiveTab] = useState("all")
  const [selectedOrder, setSelectedOrder] = useState<OrderType | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [openingCashModal, setOpeningCashModal] = useState(false)
  const [openingAmount, setOpeningAmount] = useState("")
  const [openingDate, setOpeningDate] = useState(() => new Date().toISOString().split("T")[0])

  useEffect(() => {
    if (posId && cashSessions && Array.isArray(cashSessions) && openSessions.length === 0) {
      setOpeningCashModal(true)
    } else {
      setOpeningCashModal(false)
    }
  }, [posId, cashSessions, openSessions.length])

  async function handleOpenCashSession() {
    if (!posId) return
    setIsSubmitting(true)
    try {
      const res = await fetch("/api/pos/cash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          pointOfSaleId: posId, 
          action: "open", 
          openingAmount: Number(openingAmount) || 0,
          openedAt: openingDate
        }),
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

  // Credit modal
  const [creditOrder, setCreditOrder] = useState<{ id: string; total: number; order_number: string } | null>(null)
  const [creditClientName, setCreditClientName] = useState("")
  const [creditClientPhone, setCreditClientPhone] = useState("")
  const [creditDueDate, setCreditDueDate] = useState("")
  const [creditNotes, setCreditNotes] = useState("")

  const isMobile = useIsMobile()
  const [mobileView, setMobileView] = useState<"tables" | "orders" | "menu">("tables")
  const [selectedMobileTable, setSelectedMobileTable] = useState<any>(null)

  const company = {
    name: settings?.restaurant_name || "Eclipse Lunc Bar",
    address: settings?.restaurant_address || "",
    phone: settings?.restaurant_phone || "",
    currency: settings?.currency || "CDF",
    tvaRate: settings?.tva_rate || "18",
  }

  const ordersList = Array.isArray(orders) ? orders : []
  const filteredOrders = ordersList.filter((order: OrderType) =>
    activeTab === "all" ? order.status !== "cancelled" : order.status === activeTab
  )
  const countByStatus = (status: string) => ordersList.filter((o: OrderType) => o.status === status).length

  // Cart functions
  function addToCart(item: { id: string; name: string; price: number }) {
    const unitPrice = (isPrivileged && privilegedPrices[item.id] !== undefined) 
      ? privilegedPrices[item.id] 
      : Number(item.price);

    setCart((prev) => {
      const existing = prev.find((c) => c.menuItemId === item.id)
      if (existing) return prev.map((c) => (c.menuItemId === item.id ? { ...c, quantity: c.quantity + 1, unitPrice } : c))
      return [...prev, { menuItemId: item.id, itemName: item.name, unitPrice, quantity: 1, optionsTotal: 0 }]
    })
  }

  function updateQty(menuItemId: string, delta: number) {
    setCart((prev) =>
      prev.map((c) => (c.menuItemId === menuItemId ? { ...c, quantity: Math.max(0, c.quantity + delta) } : c)).filter((c) => c.quantity > 0)
    )
  }

  const cartTotal = cart.reduce((sum, c) => sum + c.quantity * c.unitPrice, 0)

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

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault()
    if (cart.length === 0) { toast.error("Panier vide"); return }
    if (!selectedOrderWaiter) { toast.error("Veuillez sélectionner une serveuse"); return }
    setIsSubmitting(true)
    try {
      const waiter = (waiters || []).find((w: any) => w.id === selectedOrderWaiter);
      const table = (tables || []).find((t: any) => t.id === tableId);

      // Vérifier s'il existe déjà une commande en cours pour cette table
      const existingOrder = tableId 
        ? ordersList.find(o => o.table_id === tableId && o.status === "received")
        : null;

      if (existingOrder) {
        // Fusionner avec la commande existante
        const mergedItems = [...(existingOrder.items || []).map(i => ({
          menuItemId: i.menu_item_id,
          itemName: i.item_name,
          unitPrice: Number(i.unit_price),
          quantity: i.quantity,
          optionsTotal: i.options_total || 0,
        }))];

        cart.forEach(cartItem => {
          const existingItem = mergedItems.find(mi => mi.menuItemId === cartItem.menuItemId);
          if (existingItem) {
            existingItem.quantity += cartItem.quantity;
            existingItem.unitPrice = cartItem.unitPrice;
          } else {
            mergedItems.push({ ...cartItem });
          }
        });

        const res = await fetch(`/api/pos/orders/${existingOrder.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ 
            items: mergedItems, 
            cashSessionId: openSession?.id,
            privilegedClientId: isPrivileged ? privilegedClientId : null,
            clientName: isPrivileged ? clientName : undefined
          }),
        });

        if (res.ok) {
          toast.success("Commande mise à jour (Articles ajoutés)");
          
          // Print full order receipt for waiter
          const assignedWaiterName = waiter?.full_name || existingOrder.waiter_name || session?.user?.full_name;
          const html = generateOrderReceipt({
            orderNumber: existingOrder.order_number,
            date: new Date().toLocaleString("fr-FR"),
            items: cart.map(c => ({ 
              name: c.itemName, 
              qty: c.quantity, 
              unitPrice: c.unitPrice, 
              total: c.quantity * c.unitPrice 
            })),
            subtotal: cartTotal,
            taxAmount: 0,
            total: cartTotal,
            waiterName: assignedWaiterName,
            tableName: table?.table_number ? `Table ${table.table_number}` : undefined,
            clientName: clientName || undefined,
            company,
          })
          handlePrint("order", html, existingOrder.id)

          // Also print kitchen receipt if needed
          const kitchenItems = cart.filter(c => {
            const menuItem = (menuItems || []).find((m: any) => m.id === c.menuItemId)
            return menuItem?.requires_kitchen_order === true
          })

          if (kitchenItems.length > 0) {
            const kitchenHtml = generateKitchenReceipt({
              orderNumber: existingOrder.order_number,
              date: new Date().toLocaleString("fr-FR"),
              items: kitchenItems.map(c => ({ name: c.itemName, qty: c.quantity })),
              waiterName: assignedWaiterName,
              tableName: table?.table_number,
              notes: notes || undefined,
              companyName: company.name
            })
            setTimeout(() => handlePrint("kitchen", kitchenHtml, existingOrder.id), 1000)
          }
        } else {
          const d = await res.json();
          toast.error(d.error || "Erreur lors de la mise à jour");
          setIsSubmitting(false);
          return;
        }
      } else {
        // Créer une nouvelle commande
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
            waiterId: selectedOrderWaiter,
            cashSessionId: openSession?.id,
            privilegedClientId: isPrivileged ? privilegedClientId : null
          }),
        })

        const orderData = await res.json()
        
        if (!res.ok) {
          toast.error(orderData.error || "Erreur lors de la création")
          setIsSubmitting(false)
          return
        }

        toast.success("Commande creee")
        const assignedWaiterName = waiter?.full_name || orderData.waiter_name || session?.user?.full_name;
        
        // Print full order receipt for waiter
        const html = generateOrderReceipt({
          orderNumber: orderData.order_number,
          date: new Date(orderData.created_at).toLocaleString("fr-FR"),
          items: cart.map(c => ({ 
            name: c.itemName, 
            qty: c.quantity, 
            unitPrice: c.unitPrice, 
            total: c.quantity * c.unitPrice 
          })),
          subtotal: cartTotal,
          taxAmount: 0,
          total: cartTotal,
          waiterName: assignedWaiterName,
          tableName: table?.table_number ? `Table ${table.table_number}` : undefined,
          clientName: clientName || undefined,
          company,
        })
        handlePrint("order", html, orderData.id)

        // Also print kitchen receipt for new order if needed
        const kitchenItems = cart.filter(c => {
          const menuItem = (menuItems || []).find((m: any) => m.id === c.menuItemId)
          return menuItem?.requires_kitchen_order === true
        })

        if (kitchenItems.length > 0) {
          const kitchenHtml = generateKitchenReceipt({
            orderNumber: orderData.order_number,
            date: new Date(orderData.created_at).toLocaleString("fr-FR"),
            items: kitchenItems.map(c => ({ name: c.itemName, qty: c.quantity })),
            waiterName: assignedWaiterName,
            tableName: table?.table_number,
            notes: notes || undefined,
            companyName: company.name
          })
          setTimeout(() => handlePrint("kitchen", kitchenHtml, orderData.id), 1000)
        }
      }

      mutate()
      setOpen(false)
      setCart([])
      setTableId("")
      setNotes("")
      setClientName("")
      setSelectedOrderWaiter("")
      setSearchQuery("")
      setIsPrivileged(false)
      setPrivilegedClientId("")
      setPrivilegedPrices({})
    } catch (err) {
      console.error(err)
      toast.error("Erreur lors de la création")
    } finally {
      setIsSubmitting(false)
    }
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

  async function updateOrderStatus(orderId: string, status: string) {
    setIsSubmitting(true)
    try {
      const res = await fetch(`/api/pos/orders/${orderId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      })
      
      if (res.ok) { 
        toast.success("Statut mis a jour")
        mutate()
        if (selectedOrder?.id === orderId) setSelectedOrder(null) 
      } else {
        const d = await res.json()
        toast.error(d.error || "Erreur")
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  // Edit functions
  function startEditingOrder(order: OrderType) {
    const items: CartItem[] = (order.items || []).map(item => ({
      menuItemId: item.menu_item_id || "",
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
      if (existing) {
        return prev.map((c) => (c.menuItemId === item.id ? { ...c, quantity: c.quantity + 1 } : c))
      }
      return [...prev, { menuItemId: item.id, itemName: item.name, unitPrice: Number(item.price), quantity: 1, optionsTotal: 0 }]
    })
  }

  function updateEditQty(menuItemId: string, delta: number) {
    setEditCart((prev) => prev.map((c) => {
      if (c.menuItemId === menuItemId) {
        return { ...c, quantity: Math.max(0, c.quantity + delta) }
      }
      return c
    }).filter((c) => c.quantity > 0))
  }

  const editCartTotal = editCart.reduce((sum, c) => sum + c.quantity * c.unitPrice, 0)

  async function handleSaveOrderItems() {
    if (!editingOrder) return
    setIsSubmitting(true)
    try {
      const res = await fetch(`/api/pos/orders/${editingOrder.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: editCart }),
      })
      if (res.ok) {
        toast.success("Commande mise a jour")
        
        const orderData = ordersList.find(o => o.id === editingOrder.id);
        const waiter = (waiters || []).find((w: any) => w.id === orderData?.waiter_id);
        
        // Print full order receipt with NEW items
        const newItems = editCart.filter(newC => {
          const wasExisting = editingOrder.items.find(oldC => oldC.menuItemId === newC.menuItemId);
          if (wasExisting) {
            return newC.quantity > wasExisting.quantity;
          }
          return true;
        }).map(item => {
          const wasExisting = editingOrder.items.find(oldC => oldC.menuItemId === item.menuItemId);
          return {
            ...item,
            quantity: wasExisting ? item.quantity - wasExisting.quantity : item.quantity
          };
        });

        if (newItems.length > 0) {
          const html = generateOrderReceipt({
            orderNumber: orderData?.order_number || "MISE À JOUR",
            date: new Date().toLocaleString("fr-FR"),
            items: newItems.map(c => ({ 
              name: c.itemName, 
              qty: c.quantity, 
              unitPrice: c.unitPrice, 
              total: c.quantity * c.unitPrice 
            })),
            subtotal: newItems.reduce((s, c) => s + (c.quantity * c.unitPrice), 0),
            taxAmount: 0,
            total: newItems.reduce((s, c) => s + (c.quantity * c.unitPrice), 0),
            waiterName: waiter?.full_name || orderData?.waiter_name || session?.user?.full_name,
            tableName: orderData?.table_number ? `Table ${orderData.table_number}` : undefined,
            clientName: orderData?.client_name || undefined,
            company,
          })
          handlePrint("order", html, editingOrder.id)
        }

        const kitchenItems = newItems.filter(c => {
          const menuItem = (menuItems || []).find((m: any) => m.id === c.menuItemId)
          return menuItem?.requires_kitchen_order === true
        })

        if (kitchenItems.length > 0) {
          const kitchenHtml = generateKitchenReceipt({
            orderNumber: orderData?.order_number || "MISE À JOUR",
            date: new Date().toLocaleString("fr-FR"),
            items: kitchenItems.map(c => ({ name: c.itemName, qty: c.quantity })),
            waiterName: waiter?.full_name || orderData?.waiter_name || session?.user?.full_name,
            tableName: orderData?.table_number,
            companyName: company.name
          })
          setTimeout(() => handlePrint("kitchen", kitchenHtml, editingOrder.id), 1000)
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
      const body = {
        orderId: payingOrder.id,
        paymentMethod,
        amountCash: Number(amountCash) || 0,
        amountMobile: Number(amountMobile) || 0,
        amountCard: Number(amountCard) || 0,
        waiterId: selectedWaiter || null,
      }
      
      const res = await fetch("/api/pos/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      
      const data = await res.json()

      if (res.ok) {
        toast.success(`Paiement ${data.invoice_number} enregistre`)
        handlePrintReceipt(data.id)
        
        // Cloturer la commande
        await fetch(`/api/pos/orders/${payingOrder.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "closed" }),
        })

        setPayingOrder(null)
        setAmountCash(""); setAmountMobile(""); setAmountCard("")
        mutate()
      } else {
        toast.error(data.error || "Erreur")
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  // Credit functions
  function startCredit(order: { id: string; total: number; order_number: string }) {
    setCreditOrder(order)
    setCreditClientName("")
    setCreditClientPhone("")
    setCreditDueDate("")
    setCreditNotes("")
  }

  async function handleCredit() {
    if (!creditOrder) return
    if (!creditClientName.trim()) {
      toast.error("Le nom du client est obligatoire")
      return
    }
    setIsSubmitting(true)
    try {
      const body = {
        orderId: creditOrder.id,
        clientName: creditClientName,
        clientPhone: creditClientPhone || null,
        dueDate: creditDueDate || null,
        notes: creditNotes || null,
      }
      
      const res = await fetch("/api/pos/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })

      if (res.ok) {
        toast.success(`Credit cree avec succes`)
        
        // Mettre à jour le statut
        await fetch(`/api/pos/orders/${creditOrder.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "credit" }),
        })

        setCreditOrder(null)
        mutate()
      } else {
        const d = await res.json()
        toast.error(d.error || "Erreur lors de l'enregistrement du credit") 
      }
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
        items: (data.items || []).map((i: any) => ({ name: i.item_name, qty: i.quantity, unitPrice: Number(i.unit_price), total: Number(i.total) })),
        subtotal: Number(data.subtotal || data.order_total), taxAmount: Number(data.tax_amount || 0),
        total: Number(data.order_total), totalPaid: Number(data.total_paid), change: Number(data.change_amount || 0),
        paymentMethod: data.payment_method, waiterName: data.waiter_name, cashierName: data.cashier_name,
        tableName: data.table_number ? `Table ${data.table_number}` : undefined, clientName: data.client_name, company,
      })
      handlePrint("receipt", html)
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

  function handlePrintProforma(order: OrderType) {
    try {
      const html = generateOrderReceipt({
        orderNumber: order.order_number,
        date: new Date(order.created_at).toLocaleString("fr-FR"),
        items: (order.items || []).map(i => ({ 
          name: i.item_name, 
          qty: i.quantity, 
          unitPrice: Number(i.unit_price), 
          total: Number(i.total) 
        })),
        subtotal: Number(order.total),
        taxAmount: 0,
        total: Number(order.total),
        waiterName: order.waiter_name || (waiters || []).find((w: any) => w.id === order.waiter_id)?.full_name || session?.user?.full_name,
        tableName: order.table_number ? `Table ${order.table_number}` : undefined,
        clientName: order.client_name || undefined,
        company,
      })
      handlePrint("order", html, order.id)
      toast.success("Impression de l'addition lancée")
    } catch (err) {
      console.error(err)
      toast.error("Erreur impression pro-forma")
    }
  }

  const filteredMenu = (menuItems || []).filter((m: any) => {
    if (m.is_available === false) return false;
    const mCatId = m.category_id || m.categoryId;
    const matchesCategory = selectedCategory === "all" || String(mCatId) === String(selectedCategory);
    const matchesSearch = m.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  })

  if (isMobile && session?.user?.role === "waiter") {
    return (
      <div className="flex h-[calc(100vh-3rem)] flex-col bg-background">
        {/* Mobile Header */}
        <div className="flex items-center justify-between border-b border-border bg-card px-4 py-3">
          <div className="flex items-center gap-2">
            <h1 className="font-serif text-lg font-bold text-foreground">Eclipse</h1>
            <Badge variant="outline" className="text-[10px] border-primary/30 text-primary">
              {session?.user?.full_name}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
             <Button variant="outline" size="sm" onClick={() => mutate()} className="h-8 w-8 p-0 border-border text-foreground">
              <RefreshCw className="h-4 w-4" />
            </Button>
            {mobileView !== "tables" && (
              <Button variant="ghost" size="sm" onClick={() => setMobileView("tables")} className="h-8 w-8 p-0">
                <LayoutGrid className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        {/* Mobile Content */}
        <div className="flex-1 overflow-hidden">
          {mobileView === "tables" && (
            <ScrollArea className="h-full p-4">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Sélectionner une table</h2>
                <Button variant="ghost" size="sm" onClick={() => setMobileView("orders")} className="text-primary text-xs">
                  Mes commandes <List className="ml-1 h-3 w-3" />
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {(tables || []).map((t: any) => {
                  const activeOrder = ordersList.find(o => o.table_id === t.id && o.status === "received");
                  const isMine = activeOrder?.waiter_id === session.user.id;

                  return (
                    <Card 
                      key={t.id} 
                      className={`aspect-square flex flex-col items-center justify-center cursor-pointer border-2 transition-all ${
                        t.status === "available" 
                          ? "border-emerald-500/20 bg-emerald-500/5 hover:border-emerald-500/50" 
                          : isMine 
                            ? "border-primary bg-primary/10" 
                            : "border-border bg-secondary/20 opacity-60"
                      }`}
                      onClick={() => {
                        if (t.status === "available") {
                          setTableId(t.id);
                          setOrderType("dine_in");
                          setCart([]);
                          setMobileView("menu");
                        } else if (isMine && activeOrder) {
                          setSelectedOrder(activeOrder);
                          setMobileView("orders");
                        } else {
                          toast.error("Table occupée par un autre serveur");
                        }
                      }}
                    >
                      <span className={`text-lg font-bold ${t.status === "available" ? "text-emerald-500" : isMine ? "text-primary" : "text-muted-foreground"}`}>
                        {t.table_number}
                      </span>
                      <span className="text-[10px] uppercase tracking-tighter text-muted-foreground">
                        {t.status === "available" ? "Libre" : isMine ? "Ma table" : "Occupée"}
                      </span>
                    </Card>
                  )
                })}
              </div>
            </ScrollArea>
          )}

          {mobileView === "orders" && (
            <ScrollArea className="h-full p-4">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setMobileView("tables")} className="h-8 w-8 p-0">
                    <ArrowLeft className="h-4 w-4" />
                  </Button>
                  <h2 className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Mes commandes en cours</h2>
                </div>
              </div>
              
              <div className="space-y-3">
                {filteredOrders.filter(o => o.waiter_id === session.user.id).map((order: OrderType) => (
                  <Card 
                    key={order.id} 
                    className={`border-border bg-card transition-all ${selectedOrder?.id === order.id ? "ring-2 ring-primary" : ""}`}
                    onClick={() => setSelectedOrder(order)}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-bold text-foreground">{order.order_number}</span>
                        <Badge className="bg-blue-500/20 text-blue-400 border-blue-500/30 text-[10px]">
                          Table {order.table_number || "A emporter"}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground mb-3">
                        {order.items.map(i => `${i.quantity}x ${i.item_name}`).join(", ")}
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-primary">{Number(order.total).toLocaleString()} CDF</span>
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); startEditingOrder(order); setMobileView("menu") }} className="h-8 border-border text-xs">
                            <Edit2 className="mr-1 h-3 w-3" /> Modifier
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                {filteredOrders.filter(o => o.waiter_id === session.user.id).length === 0 && (
                  <div className="py-12 text-center text-muted-foreground">
                    <p className="text-sm italic">Aucune commande active pour le moment</p>
                    <Button variant="outline" size="sm" onClick={() => setMobileView("tables")} className="mt-4 border-primary text-primary">
                      Prendre une table
                    </Button>
                  </div>
                )}
              </div>
            </ScrollArea>
          )}

          {mobileView === "menu" && (
            <div className="flex h-full flex-col">
              {/* Menu Categories */}
              <div className="p-4 border-b border-border bg-card">
                <div className="flex items-center gap-2 mb-3">
                  <Button variant="ghost" size="sm" onClick={() => {
                    if (editingOrder) {
                      setEditingOrder(null);
                      setEditCart([]);
                      setMobileView("orders");
                    } else {
                      setMobileView("tables");
                    }
                  }} className="h-8 w-8 p-0">
                    <ArrowLeft className="h-4 w-4" />
                  </Button>
                  <h2 className="text-sm font-bold text-foreground">
                    {editingOrder ? `Modifier ${editingOrder.id}` : tableId ? `Table ${(tables || []).find((t:any)=>t.id===tableId)?.table_number}` : "Nouv. Commande"}
                  </h2>
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  <Button 
                    variant={selectedCategory === "all" ? "default" : "outline"} 
                    size="sm" 
                    onClick={() => setSelectedCategory("all")}
                    className="text-xs h-8 whitespace-nowrap"
                  >
                    Toutes
                  </Button>
                  {(menuCategories || []).map((c: any) => (
                    <Button 
                      key={c.id} 
                      variant={selectedCategory === c.id ? "default" : "outline"} 
                      size="sm" 
                      onClick={() => setSelectedCategory(c.id)}
                      className="text-xs h-8 whitespace-nowrap"
                    >
                      {c.name}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Menu Items */}
              <ScrollArea className="flex-1 p-4 bg-secondary/5">
                <div className="grid grid-cols-2 gap-3">
                  {filteredMenu.map((m: any) => (
                    <Card 
                      key={m.id} 
                      className="cursor-pointer border-border bg-card active:scale-95 transition-all"
                      onClick={() => {
                        if (editingOrder) addToEditCart(m);
                        else addToCart(m);
                      }}
                    >
                      <CardContent className="p-3">
                        <p className="text-xs font-medium text-foreground mb-1 line-clamp-1">{m.name}</p>
                        <p className="text-xs font-bold text-primary">{Number(m.price).toLocaleString()} CDF</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </ScrollArea>

              {/* Cart Summary (Float) */}
              {(editingOrder ? editCart.length > 0 : cart.length > 0) && (
                <div className="p-4 border-t border-border bg-card shadow-lg">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <ShoppingCart className="h-5 w-5 text-primary" />
                        <Badge className="absolute -top-2 -right-2 h-4 w-4 p-0 flex items-center justify-center text-[10px] bg-primary text-primary-foreground">
                          {editingOrder ? editCart.reduce((s,c)=>s+c.quantity,0) : cart.reduce((s,c)=>s+c.quantity,0)}
                        </Badge>
                      </div>
                      <span className="text-sm font-bold text-foreground">
                        {(editingOrder ? editCartTotal : cartTotal).toLocaleString()} CDF
                      </span>
                    </div>
                    
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button variant="outline" size="sm" className="h-8 text-xs border-border">Voir panier</Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-[90vw] rounded-xl border-border bg-card">
                        <DialogHeader><DialogTitle>Votre Panier</DialogTitle></DialogHeader>
                        <ScrollArea className="max-h-[60vh]">
                          {(editingOrder ? editCart : cart).map((c) => (
                            <div key={c.menuItemId} className="flex items-center justify-between py-3 border-b border-border/50">
                              <div className="flex-1">
                                <p className="text-sm font-medium">{c.itemName}</p>
                                <p className="text-xs text-muted-foreground">{c.unitPrice.toLocaleString()} CDF</p>
                              </div>
                              <div className="flex items-center gap-2">
                                <Button variant="ghost" size="sm" onClick={() => editingOrder ? updateEditQty(c.menuItemId, -1) : updateQty(c.menuItemId, -1)} className="h-7 w-7 p-0 border border-border"><Minus className="h-3 w-3" /></Button>
                                <span className="w-4 text-center text-xs font-bold">{c.quantity}</span>
                                <Button variant="ghost" size="sm" onClick={() => editingOrder ? updateEditQty(c.menuItemId, 1) : updateQty(c.menuItemId, 1)} className="h-7 w-7 p-0 border border-border"><Plus className="h-3 w-3" /></Button>
                              </div>
                            </div>
                          ))}
                        </ScrollArea>
                        <Button 
                          className="w-full mt-4 h-12 bg-primary text-primary-foreground" 
                          onClick={() => {
                            if (editingOrder) handleSaveOrderItems().then(() => setMobileView("orders"));
                            else handleCreateOrder({ preventDefault: () => {} } as any).then(() => setMobileView("orders"));
                          }}
                          disabled={isSubmitting}
                        >
                          {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Check className="mr-2 h-4 w-4" />}
                          Confirmer la commande
                        </Button>
                      </DialogContent>
                    </Dialog>
                  </div>
                  
                  <Button 
                    className="w-full h-12 text-lg font-bold bg-primary text-primary-foreground hover:bg-primary/90" 
                    onClick={() => {
                      if (editingOrder) handleSaveOrderItems().then(() => setMobileView("orders"));
                      else handleCreateOrder({ preventDefault: () => {} } as any).then(() => setMobileView("orders"));
                    }}
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? <Loader2 className="h-5 w-5 animate-spin mr-2" /> : "Valider"}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Mobile Navbar */}
        <div className="grid grid-cols-2 border-t border-border bg-card pb-safe">
          <button 
            onClick={() => setMobileView("tables")}
            className={`flex flex-col items-center justify-center py-2 transition-all ${mobileView === "tables" ? "text-primary bg-primary/5" : "text-muted-foreground"}`}
          >
            <LayoutGrid className="h-5 w-5 mb-1" />
            <span className="text-[10px] font-medium">Tables</span>
          </button>
          <button 
            onClick={() => setMobileView("orders")}
            className={`flex flex-col items-center justify-center py-2 transition-all ${mobileView === "orders" ? "text-primary bg-primary/5" : "text-muted-foreground"}`}
          >
            <div className="relative">
              <List className="h-5 w-5 mb-1" />
              {filteredOrders.filter(o => o.waiter_id === session.user.id).length > 0 && (
                <span className="absolute -top-1 -right-2 h-4 w-4 bg-primary text-primary-foreground text-[8px] rounded-full flex items-center justify-center border-2 border-card">
                  {filteredOrders.filter(o => o.waiter_id === session.user.id).length}
                </span>
              )}
            </div>
            <span className="text-[10px] font-medium">Commandes</span>
          </button>
        </div>
        
        {/* Reuse existing modals (Payment, Cancel, etc.) */}
        <Dialog open={!!payingOrder} onOpenChange={(open) => { if (!open) setPayingOrder(null) }}>
           {/* ... existing payment dialog content can be used or mobile-optimized ... */}
        </Dialog>
      </div>
    )
  }

  if (!posId) {
    return (
      <div className="flex h-full items-center justify-center">
        <Card className="border-border bg-card">
          <CardContent className="p-8 text-center">
            <p className="text-muted-foreground">Selectionnez un point de vente</p>
            {locations?.length > 1 && (
              <Select value={posId} onValueChange={setPosId}>
                <SelectTrigger className="mt-4 w-[200px] border-border bg-secondary text-foreground">
                  <SelectValue placeholder="Point de vente" />
                </SelectTrigger>
                <SelectContent className="border-border bg-card text-card-foreground">
                  {(locations || []).map((l: { id: string; name: string }) => (
                    <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex h-[calc(100vh-3rem)] flex-col">
      {/* Old Session Alert */}
      {isOldSession && (
        <Alert className="border-amber-500/50 bg-amber-500/10 text-amber-400 rounded-none border-x-0 border-t-0 py-2">
          <AlertTriangle className="h-4 w-4 text-amber-400" />
          <AlertDescription className="text-xs">
            Rappel : Il y a une caisse ouverte depuis le {new Date(openSession.opened_at).toLocaleString("fr-FR")}
          </AlertDescription>
        </Alert>
      )}

      {/* Header */}
      <div className="flex items-center justify-between border-b border-border bg-card px-4 py-3">
        <div className="flex items-center gap-4">
          <h1 className="font-serif text-xl font-bold text-foreground">Commandes</h1>
          {openSessions.length > 1 && (
            <div className="flex items-center gap-2 border-l border-border pl-4">
              <Label className="text-xs text-muted-foreground whitespace-nowrap">Session active :</Label>
              <Select value={selectedSessionId || openSessions[0]?.id} onValueChange={setSelectedSessionId}>
                <SelectTrigger className="h-8 border-border bg-secondary text-foreground text-xs min-w-[150px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="border-border bg-card text-card-foreground">
                  {openSessions.map((s: any) => (
                    <SelectItem key={s.id} value={s.id}>
                      {new Date(s.opened_at).toLocaleDateString("fr-FR")} ({s.opened_by_name || "Inconnu"})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => mutate()} className="border-border text-foreground" disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          </Button>
          <Dialog open={open} onOpenChange={(o) => {
            if (o && openSessions.length === 0) {
              setOpeningCashModal(true)
              return
            }
            setOpen(o)
          }}>
            <DialogTrigger asChild>
              <Button size="sm" className="bg-primary text-primary-foreground">
                <Plus className="mr-1 h-4 w-4" /> Nouvelle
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
                      {filteredMenu.map((m: any) => {
                        const displayPrice = (isPrivileged && privilegedPrices[m.id] !== undefined) 
                          ? privilegedPrices[m.id] 
                          : m.price;
                        const hasCustomPrice = isPrivileged && privilegedPrices[m.id] !== undefined;

                        return (
                          <Card 
                            key={m.id} 
                            className={`cursor-pointer border-border bg-card hover:border-primary/50 hover:shadow-md transition-all h-full ${m.requires_kitchen_order ? "border-l-4 border-l-amber-500" : ""} ${hasCustomPrice ? "ring-1 ring-primary/30" : ""}`}
                            onClick={() => addToCart(m)}
                          >
                            <CardContent className="p-3 flex flex-col h-full justify-between">
                              <div>
                                <div className="flex justify-between items-start gap-2 mb-2">
                                  <p className="text-sm font-medium text-foreground line-clamp-2">{m.name}</p>
                                  {m.requires_kitchen_order && <ChefHat className="h-3 w-3 text-amber-500 shrink-0" />}
                                </div>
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
                            {(tables || []).filter((t: any) => {
                              if (t.status === "available") return true;
                              // Si occupée, ne la montrer que si c'est une commande de ce serveur
                              if (session?.user?.role === "waiter") {
                                return ordersList.some(o => o.table_id === t.id && o.waiter_id === session.user.id && o.status === "received");
                              }
                              return true;
                            }).map((t: { id: string; table_number: string }) => (
                              <SelectItem key={t.id} value={t.id}>Table {t.table_number}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    {session?.user?.role !== "waiter" && (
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
                    )}
                    <div className="flex flex-col gap-1.5">
                      <Label className="text-xs text-muted-foreground uppercase tracking-wider">Client / Notes</Label>
                      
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
                        <Input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Nom du client..." className="border-border bg-secondary text-foreground h-9 mb-2" />
                      )}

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
                          <p className="text-xs">Sélectionnez des articles à gauche</p>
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
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Status tabs - Left sidebar */}
        <div className="flex w-44 flex-col border-r border-border bg-secondary/30 p-2 overflow-y-auto">
          <div className="mb-4 px-1">
            <Label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Date</Label>
            <Input 
              type="date" 
              value={filterDate} 
              onChange={(e) => setFilterDate(e.target.value)} 
              className="h-8 border-border bg-card text-[11px] text-foreground mb-3"
            />
            
            {session?.user?.role !== "waiter" && (
              <>
                <Label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Filtrer par serveuse</Label>
                <Select value={filterWaiterId} onValueChange={setFilterWaiterId}>
                  <SelectTrigger className="h-8 border-border bg-card text-[11px] text-foreground">
                    <SelectValue placeholder="Toutes les serveuses" />
                  </SelectTrigger>
                  <SelectContent className="border-border bg-card text-card-foreground">
                    <SelectItem value="all">Toutes</SelectItem>
                    {(waiters || []).map((w: { id: string; full_name: string }) => (
                      <SelectItem key={w.id} value={w.id}>{w.full_name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </>
            )}
          </div>

          <Label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider px-1 mb-1.5 block">Statuts</Label>
          {statusTabs.map((tab) => {
            const count = tab === "all" ? ordersList.filter((o: OrderType) => o.status !== "cancelled").length : countByStatus(tab)
            const config = tab === "all" ? { label: "Toutes", color: "text-foreground", icon: <ShoppingCart className="h-4 w-4" /> } : (statusConfig[tab] || statusConfig.received)
            return (
              <button
                key={tab}
                onClick={() => { setActiveTab(tab); setSelectedOrder(null) }}
                className={`mb-1 flex items-center justify-between rounded-lg px-3 py-3 text-left text-sm font-medium transition-all ${activeTab === tab ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
              >
                <span className="flex items-center gap-2">
                  {config.icon}
                  <span className="hidden sm:inline">{config.label}</span>
                </span>
                <Badge variant="secondary" className={`text-xs ${activeTab === tab ? "bg-primary-foreground/20 text-primary-foreground" : ""}`}>{count}</Badge>
              </button>
            )
          })}
        </div>

        {/* Orders grid */}
        <div className="flex-1 overflow-hidden">
          <ScrollArea className="h-full p-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
              {filteredOrders.map((order: OrderType) => {
                const config = statusConfig[order.status] || statusConfig.received
                return (
                  <Card
                    key={order.id}
                    className={`cursor-pointer border-2 transition-all hover:scale-[1.02] ${selectedOrder?.id === order.id ? "border-primary ring-2 ring-primary/20" : "border-border"}`}
                    onClick={() => setSelectedOrder(order)}
                  >
                    <CardHeader className="p-3 pb-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-foreground">{order.order_number}</span>
                        <Badge className={`${config.bgColor} ${config.color} border text-xs`}>
                          {config.icon}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-1 text-[10px] text-muted-foreground mt-1">
                        {order.table_number && <Badge variant="secondary" className="px-1 py-0 h-4 font-normal">Table {order.table_number}</Badge>}
                        {order.waiter_name && <Badge variant="outline" className="px-1 py-0 h-4 font-normal border-primary/30 text-primary/80">{order.waiter_name}</Badge>}
                        {order.client_name && <span className="truncate max-w-[80px]">{order.client_name}</span>}
                      </div>
                    </CardHeader>
                    <CardContent className="p-3 pt-0">
                      <div className="mb-2 text-xs text-muted-foreground">
                        {(order.items || []).slice(0, 2).map((item, i) => (
                          <div key={i}>{item.quantity}x {item.item_name}</div>
                        ))}
                        {(order.items || []).length > 2 && <div>+{(order.items || []).length - 2} autres...</div>}
                      </div>
                      <div className="mb-2 text-right font-bold text-primary">{Number(order.total).toLocaleString()} CDF</div>
                    </CardContent>
                  </Card>
                )
              })}
              {filteredOrders.length === 0 && (
                <div className="col-span-full py-12 text-center text-muted-foreground">Aucune commande</div>
              )}
            </div>
          </ScrollArea>
        </div>

        {/* Order detail panel */}
        {selectedOrder && (
          <div className="w-80 border-l border-border bg-card">
            <ScrollArea className="h-full">
              <div className="p-4">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-bold text-foreground">{selectedOrder.order_number}</h2>
                  <Button variant="ghost" size="sm" onClick={() => setSelectedOrder(null)} className="text-muted-foreground">
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {(() => {
                  const sc = statusConfig[selectedOrder.status] || statusConfig.received
                  return (
                    <Badge className={`mb-4 w-fit ${sc.bgColor} ${sc.color} border`}>
                      {sc.icon}
                      <span className="ml-1">{sc.label}</span>
                    </Badge>
                  )
                })()}

                <div className="mb-4 space-y-1 text-sm">
                  {selectedOrder.waiter_name && <p className="text-muted-foreground">Serveuse: <span className="text-primary font-medium">{selectedOrder.waiter_name}</span></p>}
                  {selectedOrder.table_number && <p className="text-muted-foreground">Table: <span className="text-foreground">{selectedOrder.table_number}</span></p>}
                  <p className="text-muted-foreground">Type: <span className="text-foreground">{selectedOrder.order_type === "dine_in" ? "Sur place" : "A emporter"}</span></p>
                  {selectedOrder.client_name && <p className="text-muted-foreground">Client: <span className="text-foreground">{selectedOrder.client_name}</span></p>}
                  <p className="text-muted-foreground">Heure: <span className="text-foreground">{new Date(selectedOrder.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span></p>
                </div>

                <div className="mb-4">
                  <p className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">Articles</p>
                  <div className="space-y-2">
                    {(selectedOrder.items || []).map((item, i) => (
                      <div key={i} className="flex justify-between text-sm">
                        <span className="text-foreground">{item.quantity}x {item.item_name}</span>
                        <span className="text-primary">{Number(item.total).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 border-t border-border pt-3 text-right">
                    <span className="text-lg font-bold text-primary">{Number(selectedOrder.total).toLocaleString()} CDF</span>
                  </div>
                </div>

                <div className="space-y-2">
                  {selectedOrder.status === "received" && (
                    <Button variant="outline" className="w-full justify-start border-border text-foreground" onClick={() => startEditingOrder(selectedOrder)} disabled={isSubmitting}>
                      <Edit2 className="mr-2 h-4 w-4" /> Modifier les articles
                    </Button>
                  )}

                  {selectedOrder.status === "received" && (
                    <div className="flex flex-col gap-2 border-y border-border py-3 my-2">
                      <Button variant="outline" className="w-full justify-start border-blue-500/50 text-blue-400" onClick={() => handlePrintProforma(selectedOrder)}>
                        <Receipt className="mr-2 h-4 w-4" /> Imprimer Addition
                      </Button>
                      <Button variant="outline" className="w-full justify-start border-primary/50 text-primary" onClick={() => startPayment({ id: selectedOrder.id, total: Number(selectedOrder.total), order_number: selectedOrder.order_number, waiter_id: selectedOrder.waiter_id })} disabled={isSubmitting}>
                        <CreditCard className="mr-2 h-4 w-4" /> Payer
                      </Button>
                    </div>
                  )}

                  {selectedOrder.status === "received" && (
                    <Button variant="outline" className="w-full justify-start border-amber-500/50 text-amber-400" onClick={() => startCredit({ id: selectedOrder.id, total: Number(selectedOrder.total), order_number: selectedOrder.order_number })} disabled={isSubmitting}>
                      <Clock className="mr-2 h-4 w-4" /> Enregistrer a credit
                    </Button>
                  )}

                  {selectedOrder.status === "closed" && (
                    <Button variant="outline" className="w-full justify-start border-border text-foreground" onClick={() => handlePrintOrderReceipt(selectedOrder.id)} disabled={isSubmitting}>
                      <Printer className="mr-2 h-4 w-4" /> Imprimer facture
                    </Button>
                  )}

                  {selectedOrder.status === "received" && (
                    <Button variant="ghost" className="w-full justify-start text-destructive hover:bg-destructive/10" onClick={() => { setCancellingOrder({ id: selectedOrder.id, order_number: selectedOrder.order_number }); setCancelReason("") }} disabled={isSubmitting}>
                      <X className="mr-2 h-4 w-4" /> Annuler
                    </Button>
                  )}
                </div>
              </div>
            </ScrollArea>
          </div>
        )}
      </div>

      {/* Edit Order Modal */}
      <Dialog open={!!editingOrder} onOpenChange={(open) => { if (!open) { setEditingOrder(null); setEditCart([]); setEditSearchQuery("") } }}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto border-border bg-card text-card-foreground">
          <DialogHeader><DialogTitle className="text-card-foreground">Modifier la commande</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-4">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <Label className="text-card-foreground">Ajouter des articles</Label>
                <div className="relative w-64">
                  <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input 
                    placeholder="Rechercher..." 
                    value={editSearchQuery}
                    onChange={(e) => setEditSearchQuery(e.target.value)}
                    className="h-9 border-border bg-secondary pl-8 text-foreground"
                    disabled={isSubmitting}
                  />
                </div>
              </div>
              <div className="grid max-h-40 grid-cols-2 gap-2 overflow-y-auto">
                {(menuItems || []).filter((m: any) => 
                  m.is_available && m.name.toLowerCase().includes(editSearchQuery.toLowerCase())
                ).map((m: any) => (
                  <Button key={m.id} type="button" variant="outline" size="sm" onClick={() => addToEditCart(m)} className="justify-between border-border text-foreground" disabled={isSubmitting}>
                    <span className="truncate">{m.name}</span>
                    <span className="ml-2 text-xs text-primary">{Number(m.price).toLocaleString()}</span>
                  </Button>
                ))}
              </div>
            </div>

            {editCart.length > 0 && (
              <Card className="border-border bg-secondary">
                <CardContent className="p-3">
                  <Label className="mb-2 block text-card-foreground">Articles de la commande</Label>
                  {editCart.map((c) => (
                    <div key={c.menuItemId} className="flex items-center justify-between py-1">
                      <span className="text-sm text-foreground">{c.itemName}</span>
                      <div className="flex items-center gap-2">
                        <Button type="button" variant="ghost" size="sm" onClick={() => updateEditQty(c.menuItemId, -1)} className="h-6 w-6 p-0 text-muted-foreground" disabled={isSubmitting}><Minus className="h-3 w-3" /></Button>
                        <span className="w-6 text-center text-sm text-foreground">{c.quantity}</span>
                        <Button type="button" variant="ghost" size="sm" onClick={() => updateEditQty(c.menuItemId, 1)} className="h-6 w-6 p-0 text-muted-foreground" disabled={isSubmitting}><Plus className="h-3 w-3" /></Button>
                        <span className="ml-2 text-sm text-primary">{(c.quantity * c.unitPrice).toLocaleString()}</span>
                      </div>
                    </div>
                  ))}
                  <div className="mt-2 border-t border-border pt-2 text-right font-bold text-primary">Total: {editCartTotal.toLocaleString()} CDF</div>
                </CardContent>
              </Card>
            )}

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => { setEditingOrder(null); setEditCart([]) }} className="flex-1 border-border text-foreground" disabled={isSubmitting}>Annuler</Button>
              <Button onClick={handleSaveOrderItems} className="flex-1 bg-primary text-primary-foreground" disabled={editCart.length === 0 || isSubmitting}>
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Check className="mr-2 h-4 w-4" />}
                Sauvegarder
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Payment Modal */}
      <Dialog open={!!payingOrder} onOpenChange={(open) => { if (!open) { setPayingOrder(null); setAmountCash(""); setAmountMobile(""); setAmountCard("") } }}>
        <DialogContent className="border-border bg-card text-card-foreground">
          <DialogHeader><DialogTitle className="text-card-foreground">Paiement - {payingOrder?.order_number}</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-4">
            <p className="text-lg font-bold text-primary">Total: {payingOrder?.total.toLocaleString()} CDF</p>

            <div className="flex flex-col gap-2">
              <Label className="text-card-foreground">Serveur(se)</Label>
              <Select value={selectedWaiter} onValueChange={setSelectedWaiter}>
                <SelectTrigger className="border-border bg-secondary text-foreground"><SelectValue placeholder="Assigner un serveur" /></SelectTrigger>
                <SelectContent className="border-border bg-card text-card-foreground">
                  {(waiters || []).map((w: { id: string; full_name: string }) => <SelectItem key={w.id} value={w.id}>{w.full_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2">
              <Label className="text-card-foreground">Mode de paiement</Label>
              <Select value={paymentMethod} onValueChange={(val) => {
                setPaymentMethod(val)
              }}>
                <SelectTrigger className="border-border bg-secondary text-foreground"><SelectValue /></SelectTrigger>
                <SelectContent className="border-border bg-card text-card-foreground">
                  <SelectItem value="cash">Especes</SelectItem>
                  <SelectItem value="mobile_money">Mobile Money</SelectItem>
                  <SelectItem value="card">Carte</SelectItem>
                  <SelectItem value="mixed">Mixte</SelectItem>
                  <SelectItem value="credit">A credit</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {paymentMethod === "credit" && (
              <div className="flex flex-col gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
                <p className="text-sm font-medium text-amber-400">Informations du credit</p>
                <div className="flex flex-col gap-2">
                  <Label className="text-card-foreground">Nom du client *</Label>
                  <Input 
                    value={creditClientName} 
                    onChange={(e) => setCreditClientName(e.target.value)} 
                    placeholder="Nom complet du client"
                    className="border-border bg-secondary text-foreground" 
                    disabled={isSubmitting}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label className="text-card-foreground">Telephone</Label>
                  <Input 
                    value={creditClientPhone} 
                    onChange={(e) => setCreditClientPhone(e.target.value)} 
                    placeholder="Optionnel"
                    className="border-border bg-secondary text-foreground" 
                    disabled={isSubmitting}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label className="text-card-foreground">Date limite</Label>
                  <Input 
                    type="date"
                    value={creditDueDate} 
                    onChange={(e) => setCreditDueDate(e.target.value)} 
                    className="border-border bg-secondary text-foreground" 
                    disabled={isSubmitting}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label className="text-card-foreground">Notes</Label>
                  <Input 
                    value={creditNotes} 
                    onChange={(e) => setCreditNotes(e.target.value)} 
                    placeholder="Optionnel"
                    className="border-border bg-secondary text-foreground" 
                    disabled={isSubmitting}
                  />
                </div>
              </div>
            )}

            {(paymentMethod === "cash" || paymentMethod === "mixed") && (
              <div className="flex flex-col gap-2">
                <Label className="text-card-foreground">Montant Especes (CDF)</Label>
                <Input type="number" value={amountCash} onChange={(e) => setAmountCash(e.target.value)} className="border-border bg-secondary text-foreground" disabled={isSubmitting} />
              </div>
            )}
            {(paymentMethod === "mobile_money" || paymentMethod === "mixed") && (
              <div className="flex flex-col gap-2">
                <Label className="text-card-foreground">Montant Mobile Money (CDF)</Label>
                <Input type="number" value={amountMobile} onChange={(e) => setAmountMobile(e.target.value)} className="border-border bg-secondary text-foreground" disabled={isSubmitting} />
              </div>
            )}
            {(paymentMethod === "card" || paymentMethod === "mixed") && (
              <div className="flex flex-col gap-2">
                <Label className="text-card-foreground">Montant Carte (CDF)</Label>
                <Input type="number" value={amountCard} onChange={(e) => setAmountCard(e.target.value)} className="border-border bg-secondary text-foreground" disabled={isSubmitting} />
              </div>
            )}

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setPayingOrder(null)} className="flex-1 border-border text-foreground" disabled={isSubmitting}>Annuler</Button>
              {paymentMethod === "credit" ? (
                <Button onClick={handleCredit} className="flex-1 bg-amber-600 hover:bg-amber-700 text-white" disabled={isSubmitting}>
                  {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Clock className="mr-2 h-4 w-4" />}
                  Enregistrer le credit
                </Button>
              ) : (
                <Button onClick={handlePayment} className="flex-1 bg-primary text-primary-foreground" disabled={isSubmitting}>
                  {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CreditCard className="mr-2 h-4 w-4" />}
                  Confirmer le paiement
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Credit Modal */}
      <Dialog open={!!creditOrder} onOpenChange={(open) => { if (!open) setCreditOrder(null) }}>
        <DialogContent className="border-border bg-card text-card-foreground">
          <DialogHeader><DialogTitle className="text-card-foreground">Enregistrer a credit - {creditOrder?.order_number}</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-4">
            <p className="text-lg font-bold text-primary">Montant: {creditOrder?.total.toLocaleString()} CDF</p>

            <div className="flex flex-col gap-2">
              <Label className="text-card-foreground">Nom du client *</Label>
              <Input 
                value={creditClientName} 
                onChange={(e) => setCreditClientName(e.target.value)} 
                placeholder="Nom complet du client"
                className="border-border bg-secondary text-foreground" 
                disabled={isSubmitting}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label className="text-card-foreground">Telephone</Label>
              <Input 
                value={creditClientPhone} 
                onChange={(e) => setCreditClientPhone(e.target.value)} 
                placeholder="Numero de telephone (optionnel)"
                className="border-border bg-secondary text-foreground" 
                disabled={isSubmitting}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label className="text-card-foreground">Date limite de paiement</Label>
              <Input 
                type="date"
                value={creditDueDate} 
                onChange={(e) => setCreditDueDate(e.target.value)} 
                className="border-border bg-secondary text-foreground" 
                disabled={isSubmitting}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label className="text-card-foreground">Notes</Label>
              <Input 
                value={creditNotes} 
                onChange={(e) => setCreditNotes(e.target.value)} 
                placeholder="Notes supplementaires (optionnel)"
                className="border-border bg-secondary text-foreground" 
                disabled={isSubmitting}
              />
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setCreditOrder(null)} className="flex-1 border-border text-foreground" disabled={isSubmitting}>Annuler</Button>
              <Button onClick={handleCredit} className="flex-1 bg-amber-600 hover:bg-amber-700 text-white" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Clock className="mr-2 h-4 w-4" />}
                Confirmer le credit
              </Button>
            </div>
          </div>
        </DialogContent>
        </Dialog>

        {/* Cancellation Modal */}
        <Dialog open={!!cancellingOrder} onOpenChange={(open) => { if (!open) { setCancellingOrder(null); setCancelReason("") } }}>
        <DialogContent className="border-border bg-card text-card-foreground">
          <DialogHeader><DialogTitle className="text-xl text-card-foreground">Annuler la commande - {cancellingOrder?.order_number}</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="rounded-lg bg-destructive/10 p-4"><p className="text-sm text-destructive">Attention: Cette action est irreversible. La commande sera marquee comme annulee.</p></div>
            <div className="flex flex-col gap-2">
              <Label className="text-card-foreground">Motif d&apos;annulation *</Label>
              <Textarea 
                value={cancelReason} 
                onChange={(e) => setCancelReason(e.target.value)} 
                placeholder="Expliquez pourquoi cette commande est annulee..." 
                className="min-h-[100px] border-border bg-secondary text-foreground" 
                disabled={isSubmitting} 
              />
            </div>
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => { setCancellingOrder(null); setCancelReason("") }} className="h-12 flex-1 border-border text-foreground" disabled={isSubmitting}>Retour</Button>
              <Button onClick={handleCancelOrder} disabled={isCancelling || !cancelReason.trim() || isSubmitting} className="h-12 flex-1 bg-destructive text-destructive-foreground hover:bg-destructive/90">
                {isCancelling ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Annulation...</> : <><X className="mr-2 h-5 w-5" /> Confirmer l&apos;annulation</>}
              </Button>
            </div>
          </div>
        </DialogContent>
        </Dialog>

        {/* Opening Cash Modal */}
      <Dialog open={openingCashModal} onOpenChange={(o) => { if (!o && openSessions.length === 0) return; setOpeningCashModal(o) }}>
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
              <Label className="text-card-foreground">Date d'ouverture</Label>
              <Input 
                type="date" 
                value={openingDate} 
                onChange={(e) => setOpeningDate(e.target.value)} 
                className="border-border bg-secondary text-foreground" 
                disabled={isSubmitting}
              />
            </div>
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
    </div>
  )
}
