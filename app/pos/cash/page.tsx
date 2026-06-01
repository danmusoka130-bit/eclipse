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
import { toast } from "sonner"
import { DollarSign, Lock, Unlock, Eye, ShoppingCart, FileText, X, Receipt, Printer, Download } from "lucide-react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ScrollArea } from "@/components/ui/scroll-area"
import * as XLSX from "xlsx"

const fetcher = (url: string) => fetch(url).then((r) => r.json())

export default function PosCashPage() {
  const { data: session } = useSWR("/api/auth/session", fetcher)
  const { data: locations } = useSWR("/api/pos-locations", fetcher)
  const [posId, setPosId] = useState("")

  useEffect(() => {
    if (session?.user?.point_of_sale_id) setPosId(session.user.point_of_sale_id)
    else if (locations?.length === 1) setPosId(locations[0].id)
  }, [session, locations])

  const { data: sessions, mutate } = useSWR(posId ? `/api/pos/cash?posId=${posId}` : null, fetcher)
  const [openAmount, setOpenAmount] = useState("")
  const [closeAmount, setCloseAmount] = useState("")
  const [closingSession, setClosingSession] = useState<string | null>(null)
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)

  const { data: sessionItemsData } = useSWR(
    selectedSessionId ? `/api/reports?type=session_items&sessionId=${selectedSessionId}` : null,
    fetcher
  )

  const { data: sessionPayments } = useSWR(
    selectedSessionId ? `/api/pos/payments?sessionId=${selectedSessionId}` : null,
    fetcher
  )

  const openSession = (sessions || []).find((s: { status: string }) => s.status === "open")
  const selectedSession = (sessions || []).find((s: { id: string }) => s.id === selectedSessionId)

  async function handleOpen() {
    const res = await fetch("/api/pos/cash", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pointOfSaleId: posId, action: "open", openingAmount: Number(openAmount) || 0 }),
    })
    if (res.ok) { toast.success("Caisse ouverte"); mutate(); setOpenAmount("") }
    else { const d = await res.json(); toast.error(d.error || "Erreur") }
  }

  async function handleClose() {
    if (!closingSession) return
    const res = await fetch("/api/pos/cash", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "close", sessionId: closingSession, closingAmount: Number(closeAmount) || 0 }),
    })
    if (res.ok) { toast.success("Caisse fermee"); mutate(); setClosingSession(null); setCloseAmount("") }
  }

  const handleExportSessionDetails = () => {
    if (!selectedSession) return

    const workbook = XLSX.utils.book_new()

    // Articles sheet
    const articlesData = (sessionItemsData?.products || []).map((item: any) => ({
      "Article": item.item_name,
      "Quantité": Number(item.total_qty),
      "Revenu (CDF)": Number(item.total_revenue)
    }))
    const articlesWs = XLSX.utils.json_to_sheet(articlesData)
    XLSX.utils.book_append_sheet(workbook, articlesWs, "Articles")

    // Payments sheet
    const paymentsData = (sessionPayments || []).map((p: any) => ({
      "Facture": p.invoice_number,
      "Montant (CDF)": Number(p.total_paid),
      "Mode": p.payment_method,
      "Serveur": p.waiter_name || "-",
      "Date": new Date(p.created_at).toLocaleString("fr-FR")
    }))
    const paymentsWs = XLSX.utils.json_to_sheet(paymentsData)
    XLSX.utils.book_append_sheet(workbook, paymentsWs, "Paiements")

    const fileName = `details_session_${new Date(selectedSession.opened_at).toISOString().split('T')[0]}.xlsx`
    XLSX.writeFile(workbook, fileName)
    toast.success("Détails de la session exportés")
  }

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <h1 className="font-serif text-2xl font-bold text-foreground">Caisse</h1>
        {!session?.user?.point_of_sale_id && locations?.length > 1 && (
          <Select value={posId} onValueChange={setPosId}>
            <SelectTrigger className="w-[180px] border-border bg-secondary text-foreground"><SelectValue placeholder="Point de vente" /></SelectTrigger>
            <SelectContent className="border-border bg-card text-card-foreground">
              {(locations || []).map((l: { id: string; name: string }) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>

      {!posId ? (
        <Card className="border-border bg-card"><CardContent className="py-12 text-center text-muted-foreground">Selectionnez un point de vente</CardContent></Card>
      ) : (
        <div className="flex flex-col gap-6">
          {openSession ? (
            <Card className="border-primary/30 bg-primary/5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-card-foreground">
                  <Unlock className="h-5 w-5 text-primary" /> Caisse ouverte
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                  <div>
                    <p className="text-xs text-muted-foreground">Fond de caisse</p>
                    <p className="text-xl font-bold text-card-foreground">{Number(openSession.opening_amount).toLocaleString()} CDF</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Ventes</p>
                    <p className="text-xl font-bold text-primary">{Number(openSession.total_sales).toLocaleString()} CDF</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Especes</p>
                    <p className="text-xl font-bold text-card-foreground">{Number(openSession.total_cash).toLocaleString()} CDF</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Mobile Money</p>
                    <p className="text-xl font-bold text-card-foreground">{Number(openSession.total_mobile).toLocaleString()} CDF</p>
                  </div>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  Ouverte par: {openSession.opened_by_name} le {new Date(openSession.opened_at).toLocaleString("fr-FR")}
                </p>
                <Button
                  onClick={() => {
                    setClosingSession(openSession.id)
                    setCloseAmount(String(Number(openSession.opening_amount) + Number(openSession.total_cash)))
                  }}
                  className="mt-4 bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  <Lock className="mr-2 h-4 w-4" /> Fermer la caisse
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-border bg-card">
              <CardContent className="p-6">
                <h3 className="mb-3 flex items-center gap-2 font-medium text-card-foreground">
                  <DollarSign className="h-5 w-5 text-primary" /> Ouvrir la caisse
                </h3>
                <div className="flex items-end gap-3">
                  <div className="flex flex-col gap-2">
                    <Label className="text-card-foreground">Fond de caisse (CDF)</Label>
                    <Input type="number" value={openAmount} onChange={(e) => setOpenAmount(e.target.value)} placeholder="0" className="border-border bg-secondary text-foreground" />
                  </div>
                  <Button onClick={handleOpen} className="bg-primary text-primary-foreground"><Unlock className="mr-2 h-4 w-4" /> Ouvrir</Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="border-border bg-card">
            <CardHeader><CardTitle className="text-base text-card-foreground">Historique</CardTitle></CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="px-4 py-3 text-left font-medium text-muted-foreground">Statut</th>
                      <th className="px-4 py-3 text-left font-medium text-muted-foreground">Ouvert par</th>
                      <th className="px-4 py-3 text-left font-medium text-muted-foreground">Fond</th>
                      <th className="px-4 py-3 text-left font-medium text-muted-foreground">Ventes</th>
                      <th className="px-4 py-3 text-left font-medium text-muted-foreground">Cloture</th>
                      <th className="px-4 py-3 text-left font-medium text-muted-foreground">Date</th>
                      <th className="px-4 py-3 text-right font-medium text-muted-foreground">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(sessions || []).map((s: { id: string; status: string; opened_by_name: string; opening_amount: number; total_sales: number; closing_amount: number; opened_at: string }) => (
                      <tr key={s.id} className="border-b border-border/50">
                        <td className="px-4 py-3"><Badge variant={s.status === "open" ? "default" : "secondary"}>{s.status === "open" ? "Ouverte" : "Fermee"}</Badge></td>
                        <td className="px-4 py-3 text-muted-foreground">{s.opened_by_name || "-"}</td>
                        <td className="px-4 py-3 text-card-foreground">{Number(s.opening_amount).toLocaleString()}</td>
                        <td className="px-4 py-3 font-medium text-primary">{Number(s.total_sales).toLocaleString()}</td>
                        <td className="px-4 py-3 text-card-foreground">{s.closing_amount ? Number(s.closing_amount).toLocaleString() : "-"}</td>
                        <td className="px-4 py-3 text-muted-foreground">{new Date(s.opened_at).toLocaleDateString("fr-FR")}</td>
                        <td className="px-4 py-3 text-right">
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-8 w-8 text-primary" 
                            onClick={() => setSelectedSessionId(s.id)}
                            title="Voir les détails"
                          >
                            <Eye className="h-4 w-4" />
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
      )}

      {/* Session Details Dialog */}
      <Dialog open={!!selectedSessionId} onOpenChange={(v) => { if (!v) setSelectedSessionId(null) }}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col border-border bg-card text-card-foreground">
          <DialogHeader className="flex flex-row items-center justify-between border-b pb-4">
            <DialogTitle className="flex items-center gap-2 font-serif text-xl">
              <FileText className="h-5 w-5 text-primary" />
              Détails de la Session - {selectedSession ? new Date(selectedSession.opened_at).toLocaleDateString("fr-FR") : ""}
            </DialogTitle>
            <Button variant="ghost" size="icon" onClick={() => setSelectedSessionId(null)} className="h-8 w-8">
              <X className="h-4 w-4" />
            </Button>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto py-4 space-y-6">
            {/* Session Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-secondary/20 p-4 rounded-xl">
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Ventes Totales</p>
                <p className="text-xl font-bold text-primary">{Number(selectedSession?.total_sales || 0).toLocaleString()} <span className="text-[10px] font-normal">CDF</span></p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Espèces</p>
                <p className="text-xl font-bold text-foreground">{Number(selectedSession?.total_cash || 0).toLocaleString()} <span className="text-[10px] font-normal">CDF</span></p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Mobile Money</p>
                <p className="text-xl font-bold text-foreground">{Number(selectedSession?.total_mobile || 0).toLocaleString()} <span className="text-[10px] font-normal">CDF</span></p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Carte</p>
                <p className="text-xl font-bold text-foreground">{Number(selectedSession?.total_card || 0).toLocaleString()} <span className="text-[10px] font-normal">CDF</span></p>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              {/* Articles Breakdown */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 px-1">
                  <ShoppingCart className="h-4 w-4 text-primary" />
                  <h3 className="font-bold text-sm uppercase tracking-wider text-muted-foreground">Articles vendus</h3>
                </div>
                <div className="border rounded-xl overflow-hidden bg-card">
                  <Table>
                    <TableHeader className="bg-secondary/30">
                      <TableRow>
                        <TableHead className="h-9 text-xs">Article</TableHead>
                        <TableHead className="h-9 text-xs text-right">Qté</TableHead>
                        <TableHead className="h-9 text-xs text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sessionItemsData?.products?.map((item: any, i: number) => (
                        <TableRow key={i} className="hover:bg-secondary/10">
                          <TableCell className="py-2 text-sm font-medium">{item.item_name}</TableCell>
                          <TableCell className="py-2 text-sm text-right font-mono">{Number(item.total_qty).toLocaleString()}</TableCell>
                          <TableCell className="py-2 text-sm text-right font-bold text-primary">{Number(item.total_revenue).toLocaleString()}</TableCell>
                        </TableRow>
                      ))}
                      {(!sessionItemsData?.products || sessionItemsData.products.length === 0) && (
                        <TableRow>
                          <TableCell colSpan={3} className="h-24 text-center text-muted-foreground italic text-xs">Aucun article vendu</TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Payments List */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 px-1">
                  <Receipt className="h-4 w-4 text-primary" />
                  <h3 className="font-bold text-sm uppercase tracking-wider text-muted-foreground">Liste des paiements</h3>
                </div>
                <div className="border rounded-xl overflow-hidden bg-card">
                  <Table>
                    <TableHeader className="bg-secondary/30">
                      <TableRow>
                        <TableHead className="h-9 text-xs">Facture</TableHead>
                        <TableHead className="h-9 text-xs text-right">Montant</TableHead>
                        <TableHead className="h-9 text-xs text-center">Mode</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sessionPayments?.map((p: any) => (
                        <TableRow key={p.id} className="hover:bg-secondary/10">
                          <TableCell className="py-2 text-[10px] font-mono">{p.invoice_number}</TableCell>
                          <TableCell className="py-2 text-sm text-right font-bold">{Number(p.total_paid).toLocaleString()}</TableCell>
                          <TableCell className="py-2 text-[10px] text-center capitalize">
                            <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 border-primary/20">{p.payment_method.replace('_', ' ')}</Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                      {(!sessionPayments || sessionPayments.length === 0) && (
                        <TableRow>
                          <TableCell colSpan={3} className="h-24 text-center text-muted-foreground italic text-xs">Aucun paiement</TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t pt-4 flex justify-between items-center">
            <Button 
              onClick={handleExportSessionDetails} 
              className="bg-green-600 text-white hover:bg-green-700"
              disabled={!sessionItemsData?.products && !sessionPayments}
            >
              <Download className="mr-2 h-4 w-4" /> Export Excel
            </Button>
            <Button variant="outline" onClick={() => setSelectedSessionId(null)}>
              Fermer
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!closingSession} onOpenChange={(v) => { if (!v) setClosingSession(null) }}>
        <DialogContent className="border-border bg-card text-card-foreground">
          <DialogHeader><DialogTitle className="text-card-foreground">Fermer la caisse</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label className="text-card-foreground">Montant en caisse (comptage physique)</Label>
              <Input type="number" value={closeAmount} onChange={(e) => setCloseAmount(e.target.value)} className="border-border bg-secondary text-foreground" />
            </div>
            <Button onClick={handleClose} className="bg-destructive text-destructive-foreground">Confirmer la fermeture</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
