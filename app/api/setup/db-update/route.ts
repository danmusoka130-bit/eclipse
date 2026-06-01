import { NextResponse } from "next/server"
import { execute } from "@/lib/db"
import { getSession } from "@/lib/auth"

export async function POST() {
  try {
    const session = await getSession()
    if (!session || (session.role !== "super_admin" && session.role !== "manager")) {
      return NextResponse.json({ error: "Accès non autorisé" }, { status: 403 })
    }

    // Migration 006: Add commissions
    await execute(`ALTER TABLE menu_categories ADD COLUMN IF NOT EXISTS commission_amount DECIMAL(12, 2) DEFAULT 0;`)
    await execute(`ALTER TABLE product_categories ADD COLUMN IF NOT EXISTS commission_amount DECIMAL(12, 2) DEFAULT 0;`)
    
    await execute(`
      CREATE TABLE IF NOT EXISTS commissions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        order_item_id UUID REFERENCES order_items(id) ON DELETE CASCADE,
        category_id UUID REFERENCES menu_categories(id) ON DELETE SET NULL,
        amount DECIMAL(12, 2) NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `)

    await execute(`CREATE INDEX IF NOT EXISTS idx_commissions_order_item ON commissions(order_item_id);`)
    await execute(`CREATE INDEX IF NOT EXISTS idx_commissions_category ON commissions(category_id);`)
    await execute(`CREATE INDEX IF NOT EXISTS idx_commissions_created ON commissions(created_at);`)
    
    return NextResponse.json({ success: true, message: "Base de données mise à jour avec succès (Commissions ajoutées)" })
  } catch (error: any) {
    console.error("DB Update error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
