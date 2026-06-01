"use client"

import { useState } from "react"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import { DollarSign, Lock, Unlock, Printer, Loader2, BarChart3, ClipboardList, RefreshCw, Trash2 } from "lucide-react"
import { generateCashClosingPDF, openPrintWindow } from "@/lib/pdf-generator"
import Link from "next/link"

const fetcher = (url: string) => fetch(url).then((r) => r.json())

export default function AdminCashPage() {
  const { data: locations } = useSWR("/api/pos-locations", fetcher)
  const { data: settings } = useSWR("/api/settings", fetcher)
  const [selectedPos, setSelectedPos] = useState("")
  const { data: sessions, mutate, isLoading: sessionsLoading } = useSWR(selectedPos ? `/api/pos/cash?posId=${selectedPos}` : null, fetcher)
  const [openAmount, setOpenAmount] = useState("")
  const [openDate, setOpenDate] = useState(() => new Date().toISOString().split("T")[0])
  const [closeAmount, setCloseAmount] = useState("")
  const [closingSession, setClosingSession] = useState<any | null>(null)
  const [viewingSession, setViewingSession] = useState<any | null>(null)
  const [sessionItems, setSessionItems] = useState<any[]>([])
  const [isLoadingItems, setIsLoadingItems] = useState(false)
  const [isOpening, setIsOpening] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const [isResetting, setIsResetting] = useState<string | null>(null)

  const company = {
    name: settings?.restaurant_name || "Eclipse Lunc Bar",
    address: settings?.restaurant_address || "",
    phone: settings?.restaurant_phone || "",
    currency: settings?.currency || "CDF",
    tvaRate: settings?.tva_rate || "18",
  }

  const handlePrint = async (type: "kitchen" | "order" | "receipt" | "closing", html: string, orderId?: string | number) => {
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

  const exchangeRate = Number(settings?.exchange_rate_usd_cdf) || 2800

  const openSessions = (sessions || []).filter((s: { status: string }) => s.status === "open")

  async function handleOpen() {
    if (!selectedPos) return
    setIsOpening(true)
    try {
      const res = await fetch("/api/pos/cash", {
        method: "POST", 
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          pointOfSaleId: selectedPos, 
          action: "open", 
          openingAmount: Number(openAmount) || 0,
          openedAt: openDate
        }),
      })
      if (res.ok) { 
        toast.success("Caisse ouverte")
        mutate()
        setOpenAmount("")
      } else { 
        const d = await res.json()
        toast.error(d.error || "Erreur") 
      }
    } finally {
      setIsOpening(false)
    }
  }

  async function handleClose() {
    if (!closingSession) return
    setIsClosing(true)
    try {
      // 1. Get items for this session
      const itemsRes = await fetch(`/api/reports?type=session_items&sessionId=${closingSession.id}`)
      const itemsData = await itemsRes.json()
      const items = itemsData.products || []

      // 2. Close session
      const res = await fetch("/api/pos/cash", {
        method: "POST", 
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          action: "close", 
          sessionId: closingSession.id, 
          closingAmount: Number(closeAmount) || 0 
        }),
      })

      if (res.ok) {
        toast.success("Caisse fermée")
        
        const posName = (locations || []).find((l: { id: string }) => l.id === selectedPos)?.name || "POS"
        const expectedAmount = Number(closingSession.opening_amount) + Number(closingSession.total_cash) - Number(closingSession.total_withdrawals || 0)
        const closingAmt = Number(closeAmount) || 0
        
        const html = generateCashClosingPDF({
          sessionId: closingSession.id,
          date: new Date().toLocaleString("fr-FR"),
          posName,
          openedBy: closingSession.opened_by_name || "-",
          closedBy: "Admin",
          openedAt: new Date(closingSession.opened_at).toLocaleString("fr-FR"),
          closedAt: new Date().toLocaleString("fr-FR"),
          openingAmount: Number(closingSession.opening_amount),
          totalSales: Number(closingSession.total_sales),
          totalCash: Number(closingSession.total_cash),
          totalMobile: Number(closingSession.total_mobile),
          totalCard: Number(closingSession.total_card),
          totalWithdrawals: Number(closingSession.total_withdrawals || 0),
          closingAmount: closingAmt,
          expectedAmount,
          difference: closingAmt - expectedAmount,
          items: items,
          exchangeRate,
          company,
        })
        handlePrint("closing", html)
        
        mutate()
        setClosingSession(null)
        setCloseAmount("")
      } else {
        const d = await res.json()
        toast.error(d.error || "Erreur")
      }
    } finally {
      setIsClosing(false)
    }
  }

  async function printClosingReport(session: any) {
    try {
      toast.loading("Génération du rapport...", { id: "print-report" })
      const itemsRes = await fetch(`/api/reports?type=session_items&sessionId=${session.id}`)
      const itemsData = await itemsRes.json()
      const items = itemsData.products || []

      const posName = (locations || []).find((l: { id: string }) => l.id === selectedPos)?.name || "POS"
      const expectedAmount = Number(session.opening_amount) + Number(session.total_cash) - Number(session.total_withdrawals || 0)
      const closingAmt = Number(session.closing_amount) || 0
      
      const html = generateCashClosingPDF({
        sessionId: session.id,
        date: new Date(session.closed_at || new Date()).toLocaleString("fr-FR"),
        posName,
        openedBy: session.opened_by_name || "-",
        closedBy: session.closed_by_name || "-",
        openedAt: new Date(session.opened_at).toLocaleString("fr-FR"),
        closedAt: session.closed_at ? new Date(session.closed_at).toLocaleString("fr-FR") : "En cours",
        openingAmount: Number(session.opening_amount),
        totalSales: Number(session.total_sales),
        totalCash: Number(session.total_cash),
        totalMobile: Number(session.total_mobile),
        totalCard: Number(session.total_card),
        totalWithdrawals: Number(session.total_withdrawals || 0),
        closingAmount: closingAmt,
        expectedAmount,
        difference: closingAmt - expectedAmount,
        items: items,
        exchangeRate,
        company,
      })
      handlePrint("closing", html)
      toast.success("Rapport généré", { id: "print-report" })
    } catch (error) {
      toast.error("Erreur lors de la génération", { id: "print-report" })
    }
  }

  async function handleViewItems(session: any) {
    setViewingSession(session)
    setIsLoadingItems(true)
    try {
      const res = await fetch(`/api/reports?type=session_items&sessionId=${session.id}`)
      const data = await res.json()
      setSessionItems(data.products || [])
    } catch (error) {
      toast.error("Erreur lors du chargement des articles")
    } finally {
      setIsLoadingItems(false)
    }
  }

  async function handleResetSession(sessionId: string) {
    if (!confirm("ATTENTION : Cette action supprimera DÉFINITIVEMENT cette session de caisse ainsi que TOUTES les commandes, paiements et opérations associés à cette période. Cette action est irréversible. Voulez-vous continuer ?")) return
    
    setIsResetting(sessionId)
    try {
      const res = await fetch("/api/pos/cash/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      })
      if (res.ok) {
        toast.success("Session réinitialisée avec succès")
        mutate()
      } else {
        const d = await res.json()
        toast.error(d.error || "Erreur lors de la réinitialisation")
      }
    } catch (error) {
      toast.error("Erreur de connexion")
    } finally {
      setIsResetting(null)
    }
  }

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <h1 className="font-serif text-2xl font-bold text-foreground">Gestion des Caisses</h1>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => mutate()} disabled={sessionsLoading}>
            <RefreshCw className={`h-4 w-4 ${sessionsLoading ? "animate-spin" : ""}`} />
          </Button>
          <Select value={selectedPos} onValueChange={setSelectedPos}>
            <SelectTrigger className="w-[250px] border-border bg-card text-card-foreground">
              <SelectValue placeholder="Choisir un point de vente" />
            </SelectTrigger>
            <SelectContent className="border-border bg-card text-card-foreground">
              {(locations || []).map((l: { id: string; name: string }) => (
                <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {!selectedPos ? (
        <Card className="border-border bg-card"><CardContent className="py-12 text-center text-muted-foreground">Selectionnez un point de vente pour voir les sessions</CardContent></Card>
      ) : (
        <div className="flex flex-col gap-6">
          {/* Active Sessions */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {openSessions.map((session: any) => (
              <Card key={session.id} className="border-primary/30 bg-primary/5">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-sm text-card-foreground">
                      <Unlock className="h-4 w-4 text-primary" /> Session Ouverte
                    </CardTitle>
                    <Badge variant="outline" className="text-[10px] border-primary/30 text-primary">
                      {new Date(session.opened_at).toLocaleDateString("fr-FR")}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <div><p className="text-[10px] text-muted-foreground uppercase">Fond</p><p className="text-sm font-bold text-card-foreground">{Number(session.opening_amount).toLocaleString()} CDF</p></div>
                      <div><p className="text-[10px] text-muted-foreground uppercase">Ventes</p><p className="text-sm font-bold text-primary">{Number(session.total_sales).toLocaleString()} CDF</p></div>
                    </div>
                    <p className="text-[10px] text-muted-foreground">Ouverte par: <span className="text-card-foreground font-medium">{session.opened_by_name}</span></p>
                    <div className="flex gap-2">
                      <Button 
                        size="sm"
                        onClick={() => { 
                          setClosingSession(session); 
                          setCloseAmount(String(Number(session.opening_amount) + Number(session.total_cash))) 
                        }} 
                        className="flex-1 bg-destructive text-destructive-foreground hover:bg-destructive/90 h-8 text-xs"
                      >
                        <Lock className="mr-2 h-3 w-3" /> Fermer
                      </Button>
                      <Button 
                        size="sm"
                        variant="outline"
                        onClick={() => handleResetSession(session.id)} 
                        disabled={isResetting === session.id}
                        className="h-8 w-8 p-0 border-destructive/30 text-destructive hover:bg-destructive/10"
                        title="Réinitialiser / Supprimer tout"
                      >
                        {isResetting === session.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}

            {/* Open New Session Card */}
            <Card className="border-dashed border-border bg-transparent flex items-center justify-center p-6">
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="ghost" className="flex flex-col h-full w-full gap-2 text-muted-foreground hover:text-primary hover:bg-primary/5">
                    <Unlock className="h-8 w-8" />
                    <span className="text-sm font-medium">Ouvrir une nouvelle session</span>
                  </Button>
                </DialogTrigger>
                <DialogContent className="border-border bg-card text-card-foreground">
                  <DialogHeader><DialogTitle className="text-card-foreground">Ouvrir une session de caisse</DialogTitle></DialogHeader>
                  <div className="flex flex-col gap-4 py-4">
                    <div className="flex flex-col gap-2">
                      <Label className="text-card-foreground text-xs uppercase">Date d'ouverture</Label>
                      <Input 
                        type="date" 
                        value={openDate} 
                        onChange={(e) => setOpenDate(e.target.value)} 
                        className="border-border bg-secondary text-foreground" 
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <Label className="text-card-foreground text-xs uppercase">Fond de caisse initial (CDF)</Label>
                      <Input 
                        type="number" 
                        value={openAmount} 
                        onChange={(e) => setOpenAmount(e.target.value)} 
                        placeholder="0" 
                        className="border-border bg-secondary text-foreground" 
                      />
                    </div>
                    <Button onClick={handleOpen} disabled={isOpening} className="bg-primary text-primary-foreground">
                      {isOpening ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unlock className="mr-2 h-4 w-4" />}
                      Confirmer l'ouverture
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </Card>
          </div>

          {/* History Table */}
          <Card className="border-border bg-card">
            <CardHeader><CardTitle className="text-base text-card-foreground">Historique des sessions</CardTitle></CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-secondary/30">
                      <th className="px-4 py-3 text-left font-medium text-muted-foreground">Statut</th>
                      <th className="px-4 py-3 text-left font-medium text-muted-foreground">Date</th>
                      <th className="px-4 py-3 text-left font-medium text-muted-foreground">Ouvert par</th>
                      <th className="px-4 py-3 text-right font-medium text-muted-foreground">Fond</th>
                      <th className="px-4 py-3 text-right font-medium text-muted-foreground">Ventes</th>
                      <th className="px-4 py-3 text-right font-medium text-muted-foreground">Différence</th>
                      <th className="px-4 py-3 text-center font-medium text-muted-foreground">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(sessions || []).map((s: any) => {
                      const expected = Number(s.opening_amount) + Number(s.total_cash) - Number(s.total_withdrawals || 0);
                      const diff = s.closing_amount ? Number(s.closing_amount) - expected : null;
                      
                      return (
                        <tr key={s.id} className="border-b border-border/50 hover:bg-secondary/10 transition-colors">
                          <td className="px-4 py-3">
                            <Badge variant={s.status === "open" ? "default" : "secondary"} className={s.status === "open" ? "bg-primary/20 text-primary border-primary/30" : ""}>
                              {s.status === "open" ? "Ouverte" : "Fermée"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {new Date(s.opened_at).toLocaleDateString("fr-FR")}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">{s.opened_by_name || "-"}</td>
                          <td className="px-4 py-3 text-right text-card-foreground font-medium">{Number(s.opening_amount).toLocaleString()}</td>
                          <td className="px-4 py-3 text-right text-primary font-bold">{Number(s.total_sales).toLocaleString()}</td>
                          <td className="px-4 py-3 text-right">
                            {diff !== null ? (
                              <span className={diff === 0 ? "text-emerald-500" : diff > 0 ? "text-blue-500" : "text-rose-500"}>
                                {diff > 0 ? "+" : ""}{diff.toLocaleString()}
                              </span>
                            ) : "-"}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-8 w-8 text-amber-500" 
                                onClick={() => handleViewItems(s)}
                                title="Voir les articles vendus"
                              >
                                <ClipboardList className="h-4 w-4" />
                              </Button>
                              <Link href={`/admin/reports?sessionId=${s.id}`}>
                                <Button variant="ghost" size="icon" className="h-8 w-8 text-primary" title="Voir le rapport détaillé">
                                  <BarChart3 className="h-4 w-4" />
                                </Button>
                              </Link>
                              {s.status === "closed" && (
                                <Button 
                                  variant="ghost" 
                                  size="icon" 
                                  className="h-8 w-8 text-muted-foreground"
                                  onClick={() => printClosingReport(s)} 
                                  title="Imprimer le ticket de cloture"
                                >
                                  <Printer className="h-4 w-4" />
                                </Button>
                              )}
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                onClick={() => handleResetSession(s.id)} 
                                disabled={isResetting === s.id}
                                className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                                title="Réinitialiser / Supprimer tout"
                              >
                                {isResetting === s.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Closing Modal */}
      <Dialog open={!!closingSession} onOpenChange={(v) => { if (!v) setClosingSession(null) }}>
        <DialogContent className="border-border bg-card text-card-foreground">
          <DialogHeader><DialogTitle className="text-card-foreground">Clôture de session - {closingSession && new Date(closingSession.opened_at).toLocaleDateString("fr-FR")}</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-4 py-4">
            <div className="rounded-lg bg-secondary/30 p-4 space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground"><span>Ventes totales :</span><span className="font-bold text-card-foreground">{Number(closingSession?.total_sales).toLocaleString()} CDF</span></div>
              <div className="flex justify-between text-xs text-muted-foreground"><span>Espèces attendues :</span><span className="font-bold text-card-foreground">{Number(Number(closingSession?.opening_amount) + Number(closingSession?.total_cash) - Number(closingSession?.total_withdrawals || 0)).toLocaleString()} CDF</span></div>
            </div>
            <div className="flex flex-col gap-2">
              <Label className="text-card-foreground text-xs uppercase">Montant réel compté (CDF)</Label>
              <Input 
                type="number" 
                value={closeAmount} 
                onChange={(e) => setCloseAmount(e.target.value)} 
                className="border-border bg-secondary text-foreground" 
                autoFocus
              />
            </div>
            <div className="flex gap-2 mt-2">
              <Button variant="outline" onClick={() => setClosingSession(null)} className="flex-1 border-border">Annuler</Button>
              <Button onClick={handleClose} disabled={isClosing} className="flex-1 bg-destructive text-destructive-foreground hover:bg-destructive/90">
                {isClosing ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirmer la clôture"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!viewingSession} onOpenChange={(v) => { if (!v) setViewingSession(null) }}>
        <DialogContent className="max-w-2xl border-border bg-card text-card-foreground">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-card-foreground">
              <ClipboardList className="h-5 w-5 text-amber-500" /> 
              Articles vendus - Session du {viewingSession && new Date(viewingSession.opened_at).toLocaleDateString('fr-FR')}
            </DialogTitle>
          </DialogHeader>
          
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4 rounded-md bg-secondary/30 p-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground uppercase">Ouverture</p>
                <p>{viewingSession && new Date(viewingSession.opened_at).toLocaleString('fr-FR')}</p>
                <p className="text-xs text-muted-foreground mt-1">Par: {viewingSession?.opened_by_name}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground uppercase">Chiffre d{"'"}affaires</p>
                <p className="text-lg font-bold text-primary">{viewingSession && Number(viewingSession.total_sales).toLocaleString()} CDF</p>
                <div className="flex justify-end gap-2 text-[10px] text-muted-foreground mt-1">
                  <span>Esp: {viewingSession && Number(viewingSession.total_cash).toLocaleString()}</span>
                  <span>Mob: {viewingSession && Number(viewingSession.total_mobile).toLocaleString()}</span>
                </div>
              </div>
            </div>

            <div className="max-h-[400px] overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-card">
                  <tr className="border-b border-border">
                    <th className="pb-2 text-left font-medium text-muted-foreground">Article</th>
                    <th className="pb-2 text-right font-medium text-muted-foreground">Qté</th>
                    <th className="pb-2 text-right font-medium text-muted-foreground">Revenu</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoadingItems ? (
                    <tr>
                      <td colSpan={3} className="py-8 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /></td>
                    </tr>
                  ) : sessionItems.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-muted-foreground">Aucun article vendu</td>
                    </tr>
                  ) : (
                    sessionItems.map((item, i) => (
                      <tr key={i} className="border-b border-border/50">
                        <td className="py-2 text-card-foreground">{item.item_name}</td>
                        <td className="py-2 text-right text-card-foreground">{item.total_qty}</td>
                        <td className="py-2 text-right font-medium text-primary">{Number(item.total_revenue).toLocaleString()} CDF</td>
                      </tr>
                    ))
                  )}
                </tbody>
                {!isLoadingItems && sessionItems.length > 0 && (
                  <tfoot className="sticky bottom-0 bg-card">
                    <tr className="border-t border-border font-bold">
                      <td className="py-2 text-card-foreground">TOTAL</td>
                      <td className="py-2 text-right text-card-foreground">{sessionItems.reduce((acc, curr) => acc + Number(curr.total_qty), 0)}</td>
                      <td className="py-2 text-right text-primary">{sessionItems.reduce((acc, curr) => acc + Number(curr.total_revenue), 0).toLocaleString()} CDF</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            <div className="flex justify-end gap-2 mt-2">
              <Button 
                variant="outline" 
                onClick={() => printClosingReport(viewingSession)}
                className="border-border text-foreground hover:bg-secondary"
              >
                <Printer className="mr-2 h-4 w-4" /> Imprimer Rapport
              </Button>
              <Button onClick={() => setViewingSession(null)} className="bg-primary text-primary-foreground">
                Fermer
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
