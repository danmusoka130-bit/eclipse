import { NextResponse } from "next/server"
import { query, transaction } from "@/lib/db"
import { getSession } from "@/lib/auth"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const prices = await query(`
      SELECT p.*, m.name as item_name
      FROM privileged_client_prices p
      JOIN menu_items m ON p.menu_item_id = m.id
      WHERE p.client_id = $1
    `, [id])

    return NextResponse.json(prices)
  } catch (error) {
    console.error("Error fetching privileged client prices:", error)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const session = await getSession()
    if (!session || !["super_admin", "manager"].includes(session.role)) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
    }

    const { prices } = await request.json() // Array of { menuItemId, customPrice }

    if (!Array.isArray(prices)) {
      return NextResponse.json({ error: "Format invalide" }, { status: 400 })
    }

    await transaction(async (q) => {
      // For each price, upsert
      for (const item of prices) {
        if (item.customPrice === null || item.customPrice === undefined || item.customPrice === "") {
          // Delete if price is cleared
          await q(`
            DELETE FROM privileged_client_prices
            WHERE client_id = $1 AND menu_item_id = $2
          `, [id, item.menuItemId])
        } else {
          await q(`
            INSERT INTO privileged_client_prices (client_id, menu_item_id, custom_price, updated_at)
            VALUES ($1, $2, $3, NOW())
            ON CONFLICT (client_id, menu_item_id)
            DO UPDATE SET custom_price = $3, updated_at = NOW()
          `, [id, item.menuItemId, item.customPrice])
        }
      }
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error updating privileged client prices:", error)
    return NextResponse.json({ error: "Erreur lors de la mise à jour des prix" }, { status: 500 })
  }
}
