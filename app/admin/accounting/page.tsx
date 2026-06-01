"use client"

import { useState } from "react"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { toast } from "sonner"
import {
  BookOpen,
  Plus,
  TrendingUp,
  TrendingDown,
  ArrowRightLeft,
  ArrowDownCircle,
  DollarSign,
  Download,
  Search,
  Calendar,
  Filter,
  LayoutGrid,
  Eye
} from "lucide-react"
import * as XLSX from "xlsx"

const fetcher = (url: string) => fetch(url).then((r) => r.json())

const typeLabels: Record<string, string> = {
  revenue: "Revenus",
  expense: "Dépenses",
  supply: "Approvisionnements",
  withdrawal: "Retraits caisse",
  adjustment: "Ajustements",
}

const typeColors: Record<string, string> = {
  revenue: "bg-emerald-500/15 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500/20",
  expense: "bg-red-500/15 text-red-500 border-red-500/20 hover:bg-red-500/20",
  supply: "bg-blue-500/15 text-blue-500 border-blue-500/20 hover:bg-blue-500/20",
  withdrawal: "bg-amber-500/15 text-amber-500 border-amber-500/20 hover:bg-amber-500/20",
  adjustment: "bg-slate-500/15 text-slate-500 border-slate-500/20 hover:bg-slate-500/20",
}

const typeIcons: Record<string, typeof TrendingUp> = {
  revenue: TrendingUp,
  expense: TrendingDown,
  supply: ArrowRightLeft,
  withdrawal: ArrowDownCircle,
  adjustment: LayoutGrid,
}

export default function AccountingPage() {
  const today = new Date()
  const firstDay = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split("T")[0]
  const lastDay = today.toISOString().split("T")[0]

  const [from, setFrom] = useState(firstDay)
  const [to, setTo] = useState(lastDay)
  const [filterType, setFilterType] = useState("all")
  const [posId, setPosId] = useState("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)

  const { data: sessionPayments } = useSWR(
    selectedSessionId ? `/api/pos/payments?sessionId=${selectedSessionId}` : null,
    fetcher
  )

  const { data: locations } = useSWR("/api/pos-locations", fetcher)
  const posParam = posId && posId !== "all" ? `&posId=${posId}` : ""
  const typeParam = filterType && filterType !== "all" ? `&type=${filterType}` : ""

  const { data: summary } = useSWR(
    `/api/accounting?type=summary&from=${from}&to=${to}${posParam}`,
    fetcher
  )
  const { data: entries, mutate } = useSWR(
    `/api/accounting?from=${from}&to=${to}${posParam}${typeParam}`,
    fetcher
  )

  const filteredEntries = (entries || []).filter((e: any) => {
    const matchesSearch = e.description.toLowerCase().includes(searchQuery.toLowerCase()) || 
                         (e.reference || "").toLowerCase().includes(searchQuery.toLowerCase())
    return matchesSearch
  })

  const exportToExcel = () => {
    const dataToExport = filteredEntries.map((e: any) => ({
      Date: new Date(e.entry_date).toLocaleDateString("fr-FR"),
      Référence: e.reference || "-",
      Type: typeLabels[e.entry_type] || e.entry_type,
      Description: e.description,
      Caisse: e.pos_name || "Général",
      "Débit (CDF)": Number(e.debit || 0),
      "Crédit (CDF)": Number(e.credit || 0),
      "Créé par": e.created_by_name || "-"
    }))

    const worksheet = XLSX.utils.json_to_sheet(dataToExport)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, "Journal")
    XLSX.writeFile(workbook, `journal_comptable_${from}_au_${to}.xlsx`)
    toast.success("Fichier Excel généré avec succès")
  }

  const [open, setOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [form, setForm] = useState({
    entryDate: lastDay,
    description: "",
    entryType: "expense",
    debit: "",
    credit: "",
    pointOfSaleId: "",
    reference: "",
  })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const res = await fetch("/api/accounting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryDate: form.entryDate,
          description: form.description,
          entryType: form.entryType,
          debit: Number(form.debit) || 0,
          credit: Number(form.credit) || 0,
          pointOfSaleId: form.pointOfSaleId === "all" ? null : (form.pointOfSaleId || null),
          reference: form.reference || null,
        }),
      })
      if (res.ok) {
        toast.success("Écriture comptable enregistrée")
        mutate()
        setOpen(false)
        setForm({ entryDate: lastDay, description: "", entryType: "expense", debit: "", credit: "", pointOfSaleId: "", reference: "" })
      } else {
        const d = await res.json()
        toast.error(d.error || "Une erreur est survenue")
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const totalRevenue = (summary?.byType || [])
    .filter((t: { entry_type: string }) => t.entry_type === "revenue")
    .reduce((s: number, t: { total_credit: number }) => s + Number(t.total_credit), 0)
  const totalExpenses = (summary?.byType || [])
    .filter((t: { entry_type: string }) => t.entry_type === "expense" || t.entry_type === "supply")
    .reduce((s: number, t: { total_debit: number }) => s + Number(t.total_debit), 0)
  const totalWithdrawals = (summary?.byType || [])
    .filter((t: { entry_type: string }) => t.entry_type === "withdrawal")
    .reduce((s: number, t: { total_debit: number }) => s + Number(t.total_debit), 0)
  const netProfit = totalRevenue - totalExpenses - totalWithdrawals

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-primary/10 p-2">
              <BookOpen className="h-6 w-6 text-primary" />
            </div>
            <h1 className="text-3xl font-bold tracking-tight">Comptabilité</h1>
          </div>
          <p className="mt-1 text-muted-foreground">Gérez vos revenus, dépenses et journaux comptables.</p>
        </div>
        
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={exportToExcel} className="h-10">
            <Download className="mr-2 h-4 w-4" /> Export Excel
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button className="h-10 shadow-md transition-all hover:shadow-lg">
                <Plus className="mr-2 h-4 w-4" /> Nouvelle Écriture
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Nouvelle écriture comptable</DialogTitle>
                <CardDescription>Ajoutez manuellement une entrée au journal de bord.</CardDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Date</Label>
                    <Input type="date" value={form.entryDate} onChange={(e) => setForm({ ...form, entryDate: e.target.value })} required />
                  </div>
                  <div className="space-y-2">
                    <Label>Type d'opération</Label>
                    <Select value={form.entryType} onValueChange={(v) => setForm({ ...form, entryType: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="revenue">Revenu</SelectItem>
                        <SelectItem value="expense">Dépense</SelectItem>
                        <SelectItem value="supply">Approvisionnement</SelectItem>
                        <SelectItem value="withdrawal">Retrait caisse</SelectItem>
                        <SelectItem value="adjustment">Ajustement</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label>Description</Label>
                  <Textarea 
                    value={form.description} 
                    onChange={(e) => setForm({ ...form, description: e.target.value })} 
                    placeholder="Détails de l'opération..."
                    className="min-h-[80px]"
                    required 
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Débit (Sortie)</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-muted-foreground text-xs">CDF</span>
                      <Input type="number" value={form.debit} onChange={(e) => setForm({ ...form, debit: e.target.value })} className="pl-12" placeholder="0" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Crédit (Entrée)</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-muted-foreground text-xs">CDF</span>
                      <Input type="number" value={form.credit} onChange={(e) => setForm({ ...form, credit: e.target.value })} className="pl-12" placeholder="0" />
                    </div>
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Référence</Label>
                    <Input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="N° Facture/Reçu" />
                  </div>
                  <div className="space-y-2">
                    <Label>Point de vente</Label>
                    <Select value={form.pointOfSaleId} onValueChange={(v) => setForm({ ...form, pointOfSaleId: v })}>
                      <SelectTrigger><SelectValue placeholder="Général" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Général (Aucun)</SelectItem>
                        {(locations || []).map((l: { id: string; name: string }) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                
                <DialogFooter className="pt-4">
                  <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? "Enregistrement..." : "Confirmer"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="overflow-hidden border-none shadow-sm ring-1 ring-border">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">Total Revenus</p>
                <p className="text-2xl font-bold text-emerald-500">{totalRevenue.toLocaleString()} <span className="text-xs font-normal">CDF</span></p>
              </div>
              <div className="rounded-full bg-emerald-500/10 p-3 text-emerald-500">
                <TrendingUp className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="overflow-hidden border-none shadow-sm ring-1 ring-border">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">Dépenses & Appro</p>
                <p className="text-2xl font-bold text-red-500">{totalExpenses.toLocaleString()} <span className="text-xs font-normal">CDF</span></p>
              </div>
              <div className="rounded-full bg-red-500/10 p-3 text-red-500">
                <TrendingDown className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-none shadow-sm ring-1 ring-border">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">Retraits Caisse</p>
                <p className="text-2xl font-bold text-amber-500">{totalWithdrawals.toLocaleString()} <span className="text-xs font-normal">CDF</span></p>
              </div>
              <div className="rounded-full bg-amber-500/10 p-3 text-amber-500">
                <ArrowDownCircle className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className={`overflow-hidden border-none shadow-sm ring-1 ring-border ${netProfit >= 0 ? "bg-primary/5 ring-primary/20" : "bg-red-500/5 ring-red-500/20"}`}>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">Résultat Net</p>
                <p className={`text-2xl font-bold ${netProfit >= 0 ? "text-primary" : "text-red-500"}`}>
                  {netProfit.toLocaleString()} <span className="text-xs font-normal">CDF</span>
                </p>
              </div>
              <div className={`rounded-full p-3 ${netProfit >= 0 ? "bg-primary/20 text-primary" : "bg-red-500/20 text-red-500"}`}>
                <DollarSign className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters Section */}
      <Card className="border-none shadow-sm ring-1 ring-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg font-semibold flex items-center gap-2">
            <Filter className="h-4 w-4 text-primary" /> Filtres & Recherche
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex-1 min-w-[240px] space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Recherche</Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input 
                  placeholder="Référence ou description..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 bg-secondary/50"
                />
              </div>
            </div>
            
            <div className="w-[160px] space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Du</Label>
              <div className="relative">
                <Calendar className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="pl-9 bg-secondary/50" />
              </div>
            </div>

            <div className="w-[160px] space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Au</Label>
              <div className="relative">
                <Calendar className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="pl-9 bg-secondary/50" />
              </div>
            </div>

            <div className="w-[160px] space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Type</Label>
              <Select value={filterType} onValueChange={setFilterType}>
                <SelectTrigger className="bg-secondary/50"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les types</SelectItem>
                  <SelectItem value="revenue">Revenus</SelectItem>
                  <SelectItem value="expense">Dépenses</SelectItem>
                  <SelectItem value="supply">Approvisionnements</SelectItem>
                  <SelectItem value="withdrawal">Retraits</SelectItem>
                  <SelectItem value="adjustment">Ajustements</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-[160px] space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Caisse</Label>
              <Select value={posId} onValueChange={setPosId}>
                <SelectTrigger className="bg-secondary/50"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les caisses</SelectItem>
                  {(locations || []).map((l: { id: string; name: string }) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Journal Table */}
      <Card className="border-none shadow-sm ring-1 ring-border">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <div>
            <CardTitle>Journal Comptable</CardTitle>
            <CardDescription>{filteredEntries.length} écritures trouvées pour cette période.</CardDescription>
          </div>
          <Badge variant="outline" className="font-mono">{filteredEntries.length}</Badge>
        </CardHeader>
        <CardContent className="p-0">
          <div className="relative w-full overflow-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[100px]">Date</TableHead>
                  <TableHead>Référence</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Caisse</TableHead>
                  <TableHead className="text-right">Débit</TableHead>
                  <TableHead className="text-right">Crédit</TableHead>
                  <TableHead className="w-[80px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEntries.map((e: any) => {
                  const Icon = typeIcons[e.entry_type] || LayoutGrid
                  const isSessionClose = e.reference?.startsWith("CLOS-")
                  return (
                    <TableRow key={e.id} className="group transition-colors hover:bg-muted/50">
                      <TableCell className="font-medium text-muted-foreground whitespace-nowrap">
                        {new Date(e.entry_date).toLocaleDateString("fr-FR")}
                      </TableCell>
                      <TableCell>
                        {e.reference ? (
                          <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-secondary text-secondary-foreground">
                            {e.reference}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">---</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`${typeColors[e.entry_type]} flex w-fit items-center gap-1.5 py-0.5`}>
                          <Icon className="h-3 w-3" />
                          {typeLabels[e.entry_type]}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-[250px]">
                        <p className="truncate text-sm" title={e.description}>
                          {e.description}
                        </p>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs font-medium text-muted-foreground">
                          {e.pos_name || "Général"}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-mono font-medium text-red-500">
                        {Number(e.debit) > 0 ? Number(e.debit).toLocaleString() : ""}
                      </TableCell>
                      <TableCell className="text-right font-mono font-medium text-emerald-500">
                        {Number(e.credit) > 0 ? Number(e.credit).toLocaleString() : ""}
                      </TableCell>
                      <TableCell>
                        {isSessionClose && (
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-8 w-8 text-primary" 
                            onClick={() => setSelectedSessionId(e.related_id)}
                            title="Voir les détails de la session"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
                {filteredEntries.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                      Aucune écriture trouvée pour ces critères.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Session Details Dialog */}
      <Dialog open={!!selectedSessionId} onOpenChange={(open) => !open && setSelectedSessionId(null)}>
        <DialogContent className="max-w-3xl max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Détails de la session de caisse</DialogTitle>
            <CardDescription>
              Liste des paiements effectués pendant cette session.
            </CardDescription>
          </DialogHeader>
          
          <div className="flex-1 overflow-auto py-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Facture</TableHead>
                  <TableHead>Commande</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Méthode</TableHead>
                  <TableHead>Serveur</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessionPayments?.map((p: any) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">{p.invoice_number}</TableCell>
                    <TableCell className="font-semibold">{p.order_number}</TableCell>
                    <TableCell>{new Date(p.created_at).toLocaleTimeString("fr-FR")}</TableCell>
                    <TableCell className="capitalize">{p.payment_method.replace("_", " ")}</TableCell>
                    <TableCell>{p.waiter_name || "-"}</TableCell>
                    <TableCell className="text-right font-bold text-primary">
                      {Number(p.total_paid).toLocaleString()} CDF
                    </TableCell>
                  </TableRow>
                ))}
                {sessionPayments?.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                      Aucun paiement trouvé pour cette session.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedSessionId(null)}>Fermer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
