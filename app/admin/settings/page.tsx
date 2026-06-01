"use client"

import React from "react"

import { useState, useEffect } from "react"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "sonner"
import { Save, Printer, Loader2 } from "lucide-react"

const fetcher = (url: string) => fetch(url).then((r) => r.json())

export default function SettingsPage() {
  const { data, mutate } = useSWR("/api/settings", fetcher)
  const [form, setForm] = useState({
    restaurant_name: "",
    restaurant_address: "",
    restaurant_phone: "",
    tva_rate: "18",
    currency: "CDF",
    exchange_rate_usd_cdf: "2800",
    low_stock_threshold: "10",
    use_print_server: "false",
  })
  const [isSaving, setIsSaving] = useState(false)
  const [isTesting, setIsTesting] = useState(false)

  useEffect(() => {
    if (data) {
      setForm({
        restaurant_name: data.restaurant_name || "",
        restaurant_address: data.restaurant_address || "",
        restaurant_phone: data.restaurant_phone || "",
        tva_rate: data.tva_rate || "18",
        currency: data.currency || "CDF",
        exchange_rate_usd_cdf: data.exchange_rate_usd_cdf || "2800",
        low_stock_threshold: data.low_stock_threshold || "10",
        use_print_server: String(data.use_print_server || "false"),
      })
    }
  }, [data])

  async function handleTestPrint() {
    setIsTesting(true)
    const testHtml = `
      <div style="font-family: monospace; width: 80mm; padding: 10px;">
        <div style="text-align: center; font-weight: bold; font-size: 1.2em;">TEST IMPRESSION</div>
        <div style="text-align: center;">${form.restaurant_name || 'Eclipse'}</div>
        <hr/>
        <p>Date: ${new Date().toLocaleString()}</p>
        <p>Mode: ${form.use_print_server === "true" ? "Serveur Centralisé" : "Navigateur"}</p>
        <div style="text-align: center; margin: 20px 0;">
          <p>L'impression fonctionne correctement !</p>
        </div>
        <hr/>
        <div style="text-align: center; font-size: 0.8em;">Eclipse Management System</div>
      </div>
    `

    try {
      if (form.use_print_server === "true") {
        const res = await fetch("/api/print-queue", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jobType: "test",
            content: testHtml
          })
        })
        if (res.ok) toast.success("Test envoyé à la file d'attente")
        else toast.error("Erreur d'envoi du test")
      } else {
        const { openPrintWindow } = await import("@/lib/pdf-generator")
        openPrintWindow(testHtml)
        toast.success("Dialogue d'impression ouvert")
      }
    } catch (error) {
      toast.error("Erreur lors du test")
    } finally {
      setIsTesting(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setIsSaving(true)
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      if (res.ok) {
        toast.success("Parametres enregistres")
        mutate()
      } else {
        toast.error("Erreur lors de la sauvegarde")
      }
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div>
      <h1 className="mb-6 font-serif text-2xl font-bold text-foreground">Parametres generaux</h1>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-card-foreground">Configuration du restaurant</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label className="text-card-foreground">Nom du restaurant</Label>
                <Input value={form.restaurant_name} onChange={(e) => setForm({ ...form, restaurant_name: e.target.value })} className="border-border bg-secondary text-foreground" />
              </div>
              <div className="flex flex-col gap-2">
                <Label className="text-card-foreground">Adresse</Label>
                <Input value={form.restaurant_address} onChange={(e) => setForm({ ...form, restaurant_address: e.target.value })} className="border-border bg-secondary text-foreground" />
              </div>
              <div className="flex flex-col gap-2">
                <Label className="text-card-foreground">Telephone</Label>
                <Input value={form.restaurant_phone} onChange={(e) => setForm({ ...form, restaurant_phone: e.target.value })} className="border-border bg-secondary text-foreground" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                  <Label className="text-card-foreground">Taux TVA (%)</Label>
                  <Input type="number" value={form.tva_rate} onChange={(e) => setForm({ ...form, tva_rate: e.target.value })} className="border-border bg-secondary text-foreground" />
                </div>
                <div className="flex flex-col gap-2">
                  <Label className="text-card-foreground">Devise principale</Label>
                  <Input value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} className="border-border bg-secondary text-foreground" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                  <Label className="text-card-foreground">Taux de change (1 USD = X CDF)</Label>
                  <Input 
                    type="number" 
                    value={form.exchange_rate_usd_cdf} 
                    onChange={(e) => setForm({ ...form, exchange_rate_usd_cdf: e.target.value })} 
                    className="border-border bg-secondary text-foreground"
                    placeholder="2800"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label className="text-card-foreground">Seuil stock faible (alerte)</Label>
                  <Input 
                    type="number" 
                    value={form.low_stock_threshold} 
                    onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })} 
                    className="border-border bg-secondary text-foreground"
                    placeholder="10"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Label className="text-card-foreground">Mode d'impression</Label>
                <Select
                  value={form.use_print_server}
                  onValueChange={(v) => setForm({ ...form, use_print_server: v })}
                >
                  <SelectTrigger className="border-border bg-secondary text-foreground">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border-border bg-card text-card-foreground">
                    <SelectItem value="false">Impression Navigateur (Standard)</SelectItem>
                    <SelectItem value="true">Serveur d'Impression Centralisé (Agent PC)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-muted-foreground italic">
                  Note: Le mode Centralisé nécessite l'Agent d'Impression actif sur le PC Caisse.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <Button type="submit" disabled={isSaving} className="w-fit bg-primary text-primary-foreground hover:bg-primary/90">
                  {isSaving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Enregistrement...
                    </>
                  ) : (
                    <>
                      <Save className="mr-2 h-4 w-4" /> Enregistrer
                    </>
                  )}
                </Button>

                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={handleTestPrint} 
                  disabled={isTesting}
                  className="border-border text-foreground hover:bg-secondary"
                >
                  {isTesting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Impression...
                    </>
                  ) : (
                    <>
                      <Printer className="mr-2 h-4 w-4" /> Tester l'imprimante
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
