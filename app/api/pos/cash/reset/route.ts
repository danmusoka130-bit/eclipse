import { NextResponse } from "next/server"
import { query, transaction } from "@/lib/db"
import { getSession } from "@/lib/auth"

export async function POST(request: Request) {
  try {
    const session = await getSession()
    if (!session || (session.role !== "super_admin" && session.role !== "manager")) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const { sessionId } = await request.json()
    if (!sessionId) {
      return NextResponse.json({ error: "Session ID requis" }, { status: 400 })
    }

    // 1. Récupérer les détails de la session
    const cashSession = (await query("SELECT * FROM cash_sessions WHERE id = $1", [sessionId]))[0]
    if (!cashSession) {
      return NextResponse.json({ error: "Session non trouvée" }, { status: 404 })
    }

    const startTime = cashSession.opened_at
    const endTime = cashSession.closed_at || new Date().toISOString()
    const posId = cashSession.point_of_sale_id

    // 2. Exécuter la suppression et la remise en stock dans une transaction
    await transaction(async (q) => {
      // Vérifier quelles tables existent pour éviter d'avorter la transaction
      const tableCheck = await q(`
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name IN ('credits', 'stock_movements', 'cash_withdrawals', 'notifications', 'order_items', 'payments', 'orders')
      `)
      const existingTables = tableCheck.map((t: any) => t.table_name)

      // Trouver les IDs des commandes liées à cette période et ce POS
      const orders = await q("SELECT id, status FROM orders WHERE point_of_sale_id = $1 AND created_at >= $2 AND created_at <= $3", [posId, startTime, endTime])
      const orderIds = orders.map((o: any) => o.id)

      if (orderIds.length > 0) {
        // --- RESTAURATION DU STOCK ---
        const stockAffectingOrders = orders.filter((o: any) => o.status === 'closed' || o.status === 'credit').map((o: any) => o.id)
        
        if (stockAffectingOrders.length > 0) {
          const itemsToRestore = await q(
            `SELECT oi.quantity, mi.product_id 
             FROM order_items oi
             JOIN menu_items mi ON mi.id = oi.menu_item_id
             WHERE oi.order_id = ANY($1::uuid[]) AND mi.product_id IS NOT NULL`,
            [stockAffectingOrders]
          )

          for (const item of itemsToRestore) {
            await q(
              `UPDATE pos_stock 
               SET quantity_units = quantity_units + $1, updated_at = NOW()
               WHERE product_id = $2 AND point_of_sale_id = $3`,
              [item.quantity, item.product_id, posId]
            )
            
            if (existingTables.includes('stock_movements')) {
              await q(
                `INSERT INTO stock_movements (product_id, point_of_sale_id, movement_type, quantity, reference, notes, created_by)
                 VALUES ($1, $2, 'adjustment', $3, $4, $5, $6)`,
                [item.product_id, posId, item.quantity, `RESET-${cashSession.id}`, `Restitution suite réinitialisation session`, session?.id || null]
              )
            }
          }
        }

        // --- SUPPRESSION DES DONNÉES ---
        if (existingTables.includes('payments')) {
          await q("DELETE FROM payments WHERE order_id = ANY($1::uuid[])", [orderIds])
        }
        
        if (existingTables.includes('credits')) {
          await q("DELETE FROM credits WHERE order_id = ANY($1::uuid[])", [orderIds])
        }

        if (existingTables.includes('notifications')) {
          await q("DELETE FROM notifications WHERE related_order_id = ANY($1::uuid[])", [orderIds])
        }

        if (existingTables.includes('order_items')) {
          await q("DELETE FROM order_items WHERE order_id = ANY($1::uuid[])", [orderIds])
        }

        await q("DELETE FROM orders WHERE id = ANY($1::uuid[])", [orderIds])
      }

      if (existingTables.includes('cash_withdrawals')) {
        await q("DELETE FROM cash_withdrawals WHERE cash_session_id = $1", [sessionId])
      }

      await q("DELETE FROM cash_sessions WHERE id = $1", [sessionId])
    })

    return NextResponse.json({ success: true, message: "Session réinitialisée et stock restauré avec succès" })
  } catch (error) {
    console.error("Reset session error:", error)
    return NextResponse.json({ error: "Erreur lors de la réinitialisation" }, { status: 500 })
  }
}
