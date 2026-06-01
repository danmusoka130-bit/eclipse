"use client"

import React from "react"

import { useState, useEffect } from "react"
import useSWR, { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "sonner"
import { Plus, Pencil, Trash2, UtensilsCrossed, ChefHat, Loader2 } from "lucide-react"

const fetcher = (url: string) => fetch(url).then((r) => r.json())

interface MenuForm {
  categoryId: string; productId: string; name: string; description: string
  price: string; imageUrl: string; isAvailable: boolean; pointOfSaleId: string; requiresKitchenOrder: boolean
}
const emptyForm: MenuForm = {
  categoryId: "", productId: "", name: "", description: "",
  price: "0", imageUrl: "", isAvailable: true, pointOfSaleId: "", requiresKitchenOrder: false
}

export default function MenuPage() {
  const { data: locations } = useSWR("/api/pos-locations", fetcher)
  const [selectedPos, setSelectedPos] = useState("")

  const { data: menuItems, mutate: mutateMenuItems, isLoading: itemsLoading } = useSWR(selectedPos ? `/api/pos/menu?posId=${selectedPos}` : null, fetcher)
  const { data: menuCategories } = useSWR("/api/pos/menu-categories", fetcher)
  const { data: products } = useSWR("/api/warehouse/products", fetcher)
  const [search, setSearch] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("all")
  
  const filtered = (menuItems || []).filter((m: any) => {
    const matchesSearch = m.name.toLowerCase().includes(search.toLowerCase()) ||
                         m.category_name?.toLowerCase().includes(search.toLowerCase())
    const matchesCategory = selectedCategory === "all" || m.category_id === selectedCategory
    return matchesSearch && matchesCategory
  })
  
  const [form, setForm] = useState<MenuForm>(emptyForm)
  const [editId, setEditId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [catOpen, setCatOpen] = useState(false)
  const [editingCat, setEditingCat] = useState<{id: string, name: string, commission_amount: number} | null>(null)
  const [catName, setCatName] = useState("")
  const [catCommission, setCatCommission] = useState("0")
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault()
    const url = editingCat ? `/api/pos/menu-categories/${editingCat.id}` : "/api/pos/menu-categories"
    const method = editingCat ? "PUT" : "POST"
    
    const res = await fetch(url, {
      method, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ 
        name: catName, 
        commissionAmount: Number(catCommission) 
      }),
    })
    if (res.ok) { 
      toast.success(editingCat ? "Categorie modifiee" : "Categorie creee")
      mutate("/api/pos/menu-categories")
      setCatName(""); setCatCommission("0"); setEditingCat(null)
      if (!editingCat) setCatOpen(false)
    }
  }

  async function handleDeleteCategory(id: string) {
    if (!confirm("Supprimer cette categorie ?")) return
    const res = await fetch(`/api/pos/menu-categories/${id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Categorie supprimee")
      mutate("/api/pos/menu-categories")
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const url = editId ? `/api/pos/menu/${editId}` : "/api/pos/menu"
      const method = editId ? "PUT" : "POST"
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, pointOfSaleId: selectedPos }),
      })
      if (res.ok) {
        toast.success(editId ? "Article mis à jour" : "Article créé")
        mutateMenuItems()
        setOpen(false)
        setEditId(null)
        setForm(emptyForm)
      } else {
        toast.error("Erreur lors de l'enregistrement")
      }
    } catch (error) {
      toast.error("Erreur de connexion")
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Supprimer cet article ?")) return
    try {
      const res = await fetch(`/api/pos/menu/${id}`, { method: "DELETE" })
      if (res.ok) {
        toast.success("Article supprimé")
        mutateMenuItems()
      } else {
        toast.error("Erreur lors de la suppression")
      }
    } catch (error) {
      toast.error("Erreur de connexion")
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <h1 className="font-serif text-2xl font-bold text-foreground">Menu</h1>
        <div className="flex flex-wrap items-center gap-3">
          <Input 
            placeholder="Rechercher..." 
            value={search} 
            onChange={(e) => setSearch(e.target.value)}
            className="w-[200px] border-border bg-secondary text-foreground"
          />
          <Select value={selectedCategory} onValueChange={setSelectedCategory}>
            <SelectTrigger className="w-[180px] border-border bg-secondary text-foreground"><SelectValue placeholder="Catégorie" /></SelectTrigger>
            <SelectContent className="border-border bg-card text-card-foreground">
              <SelectItem value="all">Toutes les catégories</SelectItem>
              {(menuCategories || []).map((c: { id: string; name: string }) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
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
          <Dialog open={catOpen} onOpenChange={(v) => { setCatOpen(v); if(!v) { setEditingCat(null); setCatName(""); setCatCommission("0") } }}>
            <DialogTrigger asChild><Button variant="outline" className="border-border text-foreground bg-transparent">Catégories</Button></DialogTrigger>
            <DialogContent className="max-w-md border-border bg-card text-card-foreground">
              <DialogHeader><DialogTitle className="text-card-foreground">Gérer les catégories</DialogTitle></DialogHeader>
              
              <form onSubmit={handleAddCategory} className="flex flex-col gap-3 border-b border-border pb-4 mb-4">
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">Nom</Label>
                    <Input value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="Nom" required className="border-border bg-secondary text-foreground h-9" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">Commission (par vente)</Label>
                    <Input type="number" value={catCommission} onChange={(e) => setCatCommission(e.target.value)} placeholder="Ex: 1000" className="border-border bg-secondary text-foreground h-9" />
                  </div>
                </div>
                <Button type="submit" size="sm" className="bg-primary text-primary-foreground">
                  {editingCat ? "Modifier" : "Ajouter"}
                </Button>
                {editingCat && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => { setEditingCat(null); setCatName(""); setCatCommission("0") }}>
                    Annuler
                  </Button>
                )}
              </form>

              <div className="max-h-[300px] overflow-y-auto flex flex-col gap-2">
                <Label className="text-xs font-bold mb-1">Catégories existantes</Label>
                {(menuCategories || []).map((c: any) => (
                  <div key={c.id} className="flex items-center justify-between p-2 rounded-md bg-secondary/30 border border-border/50">
                    <div>
                      <p className="font-medium text-sm">{c.name}</p>
                      <p className="text-[10px] text-muted-foreground">Commission: {Number(c.commission_amount).toLocaleString()} CDF</p>
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => {
                        setEditingCat(c)
                        setCatName(c.name)
                        setCatCommission(String(c.commission_amount))
                      }} className="h-7 w-7 p-0"><Pencil className="h-3 w-3" /></Button>
                      <Button variant="ghost" size="sm" onClick={() => handleDeleteCategory(c.id)} className="h-7 w-7 p-0 text-destructive"><Trash2 className="h-3 w-3" /></Button>
                    </div>
                  </div>
                ))}
              </div>
            </DialogContent>
          </Dialog>
          {selectedPos && (
            <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) { setEditId(null); setForm(emptyForm) } }}>
              <DialogTrigger asChild>
                <Button className="bg-primary text-primary-foreground hover:bg-primary/90"><Plus className="mr-2 h-4 w-4" /> Ajouter</Button>
              </DialogTrigger>
              <DialogContent className="max-h-[80vh] overflow-y-auto border-border bg-card text-card-foreground">
                <DialogHeader><DialogTitle className="text-card-foreground">{editId ? "Modifier" : "Nouvel"} article</DialogTitle></DialogHeader>
                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <Label className="text-card-foreground">Nom</Label>
                    <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required className="border-border bg-secondary text-foreground" />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label className="text-card-foreground">Categorie menu</Label>
                    <Select value={form.categoryId} onValueChange={(v) => setForm({ ...form, categoryId: v })}>
                      <SelectTrigger className="border-border bg-secondary text-foreground"><SelectValue placeholder="Choisir" /></SelectTrigger>
                      <SelectContent className="border-border bg-card text-card-foreground">
                        {(menuCategories || []).map((c: { id: string; name: string }) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label className="text-card-foreground">Produit lie (optionnel)</Label>
                    <Select value={form.productId} onValueChange={(v) => setForm({ ...form, productId: v })}>
                      <SelectTrigger className="border-border bg-secondary text-foreground"><SelectValue placeholder="Aucun" /></SelectTrigger>
                      <SelectContent className="border-border bg-card text-card-foreground">
                        {(products || []).map((p: { id: string; name: string }) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label className="text-card-foreground">Description</Label>
                    <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="border-border bg-secondary text-foreground" />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label className="text-card-foreground">Prix (CDF)</Label>
                    <Input type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required className="border-border bg-secondary text-foreground" />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label className="text-card-foreground">URL Image</Label>
                    <Input value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} className="border-border bg-secondary text-foreground" />
                  </div>
                  <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
                    <div className="flex items-center justify-between">
                      <Label className="text-card-foreground font-medium">Disponible</Label>
                      <Switch checked={form.isAvailable} onCheckedChange={(v) => setForm({ ...form, isAvailable: v })} />
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex flex-col gap-0.5">
                        <Label className="text-card-foreground font-medium">Exige un bon cuisine</Label>
                        <p className="text-xs text-muted-foreground">Imprimera un ticket separe pour la cuisine</p>
                      </div>
                      <Switch checked={form.requiresKitchenOrder} onCheckedChange={(v) => setForm({ ...form, requiresKitchenOrder: v })} />
                    </div>
                  </div>
                  <Button type="submit" disabled={isSubmitting} className="bg-primary text-primary-foreground hover:bg-primary/90">
                    {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : (editId ? "Modifier" : "Creer")}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {!selectedPos ? (
        <Card className="border-border bg-card"><CardContent className="py-12 text-center text-muted-foreground">Selectionnez un point de vente</CardContent></Card>
      ) : itemsLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(filtered as any[]).map((item: { id: string; name: string; description: string; price: number; category_name: string; is_available: boolean; image_url: string; category_id: string; product_id: string; requires_kitchen_order: boolean }) => (
            <Card key={item.id} className="border-border bg-card">
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                      <UtensilsCrossed className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-medium text-card-foreground">{item.name}</h3>
                      <p className="text-xs text-muted-foreground">{item.category_name || "Sans categorie"}</p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge variant={item.is_available ? "default" : "destructive"}>
                      {item.is_available ? "Disponible" : "Indisponible"}
                    </Badge>
                    {item.requires_kitchen_order && (
                      <Badge variant="outline" className="border-amber-500 text-amber-500 bg-amber-500/5">
                        <ChefHat className="mr-1 h-3 w-3" /> Cuisine
                      </Badge>
                    )}
                  </div>
                </div>
                {item.description && <p className="mt-2 text-sm text-muted-foreground line-clamp-2">{item.description}</p>}
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-lg font-bold text-primary">{Number(item.price).toLocaleString()} CDF</span>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => {
                      setEditId(item.id)
                      setForm({
                        categoryId: item.category_id || "",
                        productId: item.product_id || "",
                        name: item.name,
                        description: item.description || "",
                        price: String(item.price),
                        imageUrl: item.image_url || "",
                        isAvailable: item.is_available,
                        pointOfSaleId: selectedPos,
                        requiresKitchenOrder: item.requires_kitchen_order
                      })
                      setOpen(true)
                    }} className="text-muted-foreground hover:text-foreground"><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(item.id)} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
          {filtered.length === 0 && (
            <Card className="col-span-full border-border bg-card"><CardContent className="py-8 text-center text-muted-foreground">Aucun article dans le menu</CardContent></Card>
          )}
        </div>
      )}
    </div>
  )
}
