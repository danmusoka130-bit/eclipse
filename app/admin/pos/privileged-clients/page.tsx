"use client"

import React, { useState } from "react"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { toast } from "sonner"
import { Plus, Edit2, Trash2, Search, DollarSign, X, Loader2 } from "lucide-react"

const fetcher = (url: string) => fetch(url).then((r) => r.json())

interface PrivilegedClient {
  id: string
  name: string
  phone: string | null
  email: string | null
  created_at: string
}

interface CustomPrice {
  menu_item_id: string
  custom_price: number
  item_name: string
}

export default function PrivilegedClientsPage() {
  const { data: clients, mutate: mutateClients } = useSWR<PrivilegedClient[]>("/api/admin/privileged-clients", fetcher)
  const { data: locations } = useSWR("/api/pos-locations", fetcher)
  const [selectedPos, setSelectedPos] = useState("")
  
  // Update fetcher for menuItems to include posId
  const { data: menuItems } = useSWR(selectedPos ? `/api/pos/menu?posId=${selectedPos}` : null, fetcher)

  // Initialize selectedPos from first location if not set
  React.useEffect(() => {
    if (locations && locations.length > 0 && !selectedPos) {
      setSelectedPos(locations[0].id)
    }
  }, [locations, selectedPos])
  
  const [searchTerm, setSearchTerm] = useState("")
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isPricesOpen, setIsPricesOpen] = useState(false)
  
  const [selectedClient, setSelectedClient] = useState<PrivilegedClient | null>(null)
  const [formData, setFormData] = useState({ name: "", phone: "", email: "" })
  const [customPrices, setCustomPrices] = useState<Record<string, string>>({})
  const [isSubmitting, setIsSubmitting] = useState(false)

  const filteredClients = (clients || []).filter(c => 
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    (c.phone || "").includes(searchTerm)
  )

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const res = await fetch("/api/admin/privileged-clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })
      if (res.ok) {
        toast.success("Client créé")
        mutateClients()
        setIsCreateOpen(false)
        setFormData({ name: "", phone: "", email: "" })
      } else {
        const d = await res.json()
        toast.error(d.error || "Erreur")
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedClient) return
    setIsSubmitting(true)
    try {
      const res = await fetch(`/api/admin/privileged-clients/${selectedClient.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })
      if (res.ok) {
        toast.success("Client mis à jour")
        mutateClients()
        setIsEditOpen(false)
      } else {
        const d = await res.json()
        toast.error(d.error || "Erreur")
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm("Supprimer ce client ?")) return
    try {
      const res = await fetch(`/api/admin/privileged-clients/${id}`, { method: "DELETE" })
      if (res.ok) {
        toast.success("Client supprimé")
        mutateClients()
      } else {
        const d = await res.json()
        toast.error(d.error || "Erreur")
      }
    } catch (error) {
      toast.error("Erreur lors de la suppression")
    }
  }

  const openPrices = async (client: PrivilegedClient) => {
    setSelectedClient(client)
    setIsPricesOpen(true)
    setCustomPrices({})
    try {
      const res = await fetch(`/api/admin/privileged-clients/${client.id}/prices`)
      const data: CustomPrice[] = await res.json()
      const priceMap: Record<string, string> = {}
      data.forEach(p => {
        priceMap[p.menu_item_id] = String(p.custom_price)
      })
      setCustomPrices(priceMap)
    } catch (error) {
      toast.error("Erreur lors du chargement des prix")
    }
  }

  const handleSavePrices = async () => {
    if (!selectedClient) return
    setIsSubmitting(true)
    try {
      const pricesArray = Object.entries(customPrices).map(([menuItemId, price]) => ({
        menuItemId,
        customPrice: price === "" ? null : Number(price)
      }))
      
      const res = await fetch(`/api/admin/privileged-clients/${selectedClient.id}/prices`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prices: pricesArray }),
      })
      
      if (res.ok) {
        toast.success("Prix mis à jour")
        setIsPricesOpen(false)
      } else {
        const d = await res.json()
        toast.error(d.error || "Erreur")
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-2xl font-bold text-foreground">Gestion des Clients Privilégiés</h1>
        <div className="flex items-center gap-3">
          <Select value={selectedPos} onValueChange={setSelectedPos}>
            <SelectTrigger className="w-[200px] border-border bg-secondary text-foreground">
              <SelectValue placeholder="Point de vente" />
            </SelectTrigger>
            <SelectContent className="border-border bg-card text-card-foreground">
              {(locations || []).map((l: { id: string; name: string }) => (
                <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={() => setIsCreateOpen(true)} className="bg-primary text-primary-foreground">
            <Plus className="mr-2 h-4 w-4" /> Nouveau Client
          </Button>
        </div>
      </div>

      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Rechercher par nom ou téléphone..."
                className="pl-9 border-border bg-secondary/50"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                <TableHead className="text-muted-foreground">Nom</TableHead>
                <TableHead className="text-muted-foreground">Téléphone</TableHead>
                <TableHead className="text-muted-foreground">Email</TableHead>
                <TableHead className="text-right text-muted-foreground">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredClients.map((client) => (
                <TableRow key={client.id} className="border-border hover:bg-secondary/20">
                  <TableCell className="font-medium text-foreground">{client.name}</TableCell>
                  <TableCell className="text-foreground">{client.phone || "-"}</TableCell>
                  <TableCell className="text-foreground">{client.email || "-"}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openPrices(client)}
                        className="text-primary hover:text-primary hover:bg-primary/10"
                        title="Modifier les prix"
                      >
                        <DollarSign className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setSelectedClient(client)
                          setFormData({ name: client.name, phone: client.phone || "", email: client.email || "" })
                          setIsEditOpen(true)
                        }}
                        className="text-blue-500 hover:text-blue-500 hover:bg-blue-500/10"
                      >
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(client.id)}
                        className="text-red-500 hover:text-red-500 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {filteredClients.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                    Aucun client trouvé
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Create Modal */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="border-border bg-card text-card-foreground">
          <DialogHeader>
            <DialogTitle>Nouveau Client Privilégié</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Nom complet *</Label>
              <Input
                id="name"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="border-border bg-secondary"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Téléphone</Label>
              <Input
                id="phone"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="border-border bg-secondary"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="border-border bg-secondary"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setIsCreateOpen(false)} disabled={isSubmitting}>
                Annuler
              </Button>
              <Button type="submit" disabled={isSubmitting} className="bg-primary text-primary-foreground">
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Créer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Modal */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="border-border bg-card text-card-foreground">
          <DialogHeader>
            <DialogTitle>Modifier le Client</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleUpdate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Nom complet *</Label>
              <Input
                id="edit-name"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="border-border bg-secondary"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-phone">Téléphone</Label>
              <Input
                id="edit-phone"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="border-border bg-secondary"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-email">Email</Label>
              <Input
                id="edit-email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="border-border bg-secondary"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setIsEditOpen(false)} disabled={isSubmitting}>
                Annuler
              </Button>
              <Button type="submit" disabled={isSubmitting} className="bg-primary text-primary-foreground">
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Enregistrer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Prices Modal */}
      <Dialog open={isPricesOpen} onOpenChange={setIsPricesOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col border-border bg-card text-card-foreground p-0 overflow-hidden">
          <DialogHeader className="px-6 py-4 border-b border-border">
            <DialogTitle>Prix personnalisés pour {selectedClient?.name}</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto p-6">
            <div className="space-y-8">
              <p className="text-sm text-muted-foreground">
                Laissez vide pour utiliser le prix par défaut du menu. Les prix modifiés sont indiqués avec un badge.
              </p>
              
              {/* Group items by category */}
              {Object.entries(
                (menuItems || []).reduce((acc: any, item: any) => {
                  const catName = item.category_name || "Sans catégorie";
                  if (!acc[catName]) acc[catName] = [];
                  acc[catName].push(item);
                  return acc;
                }, {})
              ).map(([category, items]: [string, any]) => (
                <div key={category} className="space-y-4">
                  <h3 className="font-bold text-sm uppercase tracking-wider text-primary border-b border-primary/20 pb-1">{category}</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {items.map((item: any) => {
                      const isModified = customPrices[item.id] !== undefined && customPrices[item.id] !== "";
                      return (
                        <div key={item.id} className={`flex items-center justify-between p-3 rounded-lg border transition-colors ${isModified ? "border-primary bg-primary/5" : "border-border bg-secondary/20"}`}>
                          <div className="flex-1 min-w-0 mr-4">
                            <div className="flex items-center gap-2">
                              <p className="font-medium text-foreground truncate">{item.name}</p>
                              {isModified && <span className="text-[10px] bg-primary text-primary-foreground px-1.5 py-0.5 rounded-full font-bold uppercase">Modifié</span>}
                            </div>
                            <p className="text-xs text-muted-foreground">Prix standard: {Number(item.price).toLocaleString()} CDF</p>
                          </div>
                          <div className="w-32">
                            <Input
                              type="number"
                              placeholder={String(item.price)}
                              value={customPrices[item.id] || ""}
                              onChange={(e) => setCustomPrices({ ...customPrices, [item.id]: e.target.value })}
                              className={`border-border bg-card text-foreground h-9 ${isModified ? "ring-1 ring-primary" : ""}`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <DialogFooter className="px-6 py-4 border-t border-border bg-secondary/10">
            <Button type="button" variant="ghost" onClick={() => setIsPricesOpen(false)} disabled={isSubmitting}>
              Annuler
            </Button>
            <Button onClick={handleSavePrices} disabled={isSubmitting} className="bg-primary text-primary-foreground">
              {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Enregistrer les prix"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
