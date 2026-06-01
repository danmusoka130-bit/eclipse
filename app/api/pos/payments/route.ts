import { NextResponse } from "next/server"
import { query } from "@/lib/db"
import { generateRef } from "@/lib/db"
import { getSession } from "@/lib/auth"

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const posId = searchParams.get("posId")
    const orderId = searchParams.get("orderId")
    const sessionId = searchParams.get("sessionId")
    
    let sql = `SELECT p.*, o.order_number, o.total as order_total, u.full_name as created_by_name,
                      u_waiter.full_name as waiter_name
               FROM payments p
               JOIN orders o ON o.id = p.order_id
               LEFT JOIN users u ON u.id = p.created_by
               LEFT JOIN users u_waiter ON u_waiter.id = p.waiter_id`
    const params: string[] = []
    let paramIndex = 1
    const conditions: string[] = []
    
    if (posId) { 
      conditions.push(`o.point_of_sale_id = $${paramIndex}`)
      params.push(posId)
      paramIndex++
    }
    
    if (orderId) {
      conditions.push(`p.order_id = $${paramIndex}`)
      params.push(orderId)
      paramIndex++
    }

    if (sessionId) {
      conditions.push(`o.cash_session_id = $${paramIndex}`)
      params.push(sessionId)
      paramIndex++
    }
    
    if (conditions.length > 0) {
      sql += " WHERE " + conditions.join(" AND ")
    }
    
    sql += " ORDER BY p.created_at DESC LIMIT 100"
    return NextResponse.json(await query(sql, params))
  } catch (error) { console.error(error); return NextResponse.json([]) }
}

export async function POST(request: Request) {
  try {
    const session = await getSession()
    const { orderId, paymentMethod, amountCash, amountMobile, amountCard, waiterId } = await request.json()
    if (!orderId || !paymentMethod) return NextResponse.json({ error: "Champs requis" }, { status: 400 })

    const order = await query("SELECT *, order_number FROM orders WHERE id = $1", [orderId])
    if (!order[0]) return NextResponse.json({ error: "Commande introuvable" }, { status: 404 })

    const orderNumber = order[0].order_number
    const totalPaid = (amountCash || 0) + (amountMobile || 0) + (amountCard || 0)
    const changeAmount = Math.max(0, totalPaid - Number(order[0].total))
    const invoiceNumber = generateRef("FACT")

    // Resolve waiter: use provided waiterId, or the order creator
    const resolvedWaiterId = waiterId || order[0].created_by || null

    const result = await query(
      `INSERT INTO payments (order_id, invoice_number, payment_method, amount_cash, amount_mobile, amount_card, total_paid, change_amount, created_by, waiter_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [orderId, invoiceNumber, paymentMethod, amountCash || 0, amountMobile || 0, amountCard || 0, totalPaid, changeAmount, session?.id || null, resolvedWaiterId]
    )

    // Update order status to closed
    await query("UPDATE orders SET status = 'closed', updated_at = NOW() WHERE id = $1", [orderId])

    // Free the table if associated
    if (order[0].table_id) {
      // Check if there are other active orders for this table
      const activeOrders = await query(
        "SELECT id FROM orders WHERE table_id = $1 AND status = 'received' AND id != $2",
        [order[0].table_id, orderId]
      )
      if (activeOrders.length === 0) {
        await query("UPDATE restaurant_tables SET status = 'available' WHERE id = $1", [order[0].table_id])
      }
    }

    // Update cash session if open
    const cashSession = await query(
      "SELECT id FROM cash_sessions WHERE status = 'open' AND (id = $1 OR point_of_sale_id = (SELECT point_of_sale_id FROM orders WHERE id = $2)) ORDER BY (id = $1) DESC, opened_at DESC LIMIT 1",
      [order[0].cash_session_id, orderId]
    )
    if (cashSession[0]) {
      await query(
        `UPDATE cash_sessions SET total_sales = total_sales + $1, total_cash = total_cash + $2,
         total_mobile = total_mobile + $3, total_card = total_card + $4 WHERE id = $5`,
        [Number(order[0].total), amountCash || 0, amountMobile || 0, amountCard || 0, cashSession[0].id]
      )
    }

    /* 
    // Record in accounting journal - DISABLED: aggregated at session close
    await query(
      `INSERT INTO accounting_entries (entry_date, reference, description, entry_type, debit, credit, point_of_sale_id, related_id, created_by)
       VALUES (CURRENT_DATE, $1, $2, 'revenue', 0, $3, $4, $5, $6)`,
      [invoiceNumber, `Vente ${invoiceNumber} - ${orderNumber}`, Number(order[0].total), order[0].point_of_sale_id, result[0].id, session?.id || null]
    ).catch(() => {}) 
    */

    // Update POS stock based on order items
    const orderItems = await query(
      `SELECT oi.quantity, mi.product_id 
       FROM order_items oi
       JOIN menu_items mi ON mi.id = oi.menu_item_id
       WHERE oi.order_id = $1 AND mi.product_id IS NOT NULL`,
      [orderId]
    )

    for (const item of orderItems) {
      if (item.product_id) {
        // Deduct quantity from POS stock and get new quantity
        const stockUpdate = await query(
          `UPDATE pos_stock 
           SET quantity_units = quantity_units - $1, updated_at = NOW()
           WHERE product_id = $2 AND point_of_sale_id = $3
           RETURNING quantity_units`,
          [item.quantity, item.product_id, order[0].point_of_sale_id]
        )

        const newQty = stockUpdate[0]?.quantity_units || 0

        // Check against product threshold
        const productInfo = await query(
          "SELECT name, low_stock_threshold FROM products WHERE id = $1",
          [item.product_id]
        )
        
        const threshold = productInfo[0]?.low_stock_threshold || 5
        const productName = productInfo[0]?.name || "Produit inconnu"

        if (newQty <= threshold) {
          // Create notification
          await query(
            `INSERT INTO notifications (point_of_sale_id, type, title, message, related_order_id)
             VALUES ($1, 'low_stock', $2, $3, $4)`,
            [
              order[0].point_of_sale_id, 
              "Alerte Stock Bas", 
              `Le stock de ${productName} est critique (${newQty} unités restantes).`,
              orderId
            ]
          ).catch(e => console.error("Notification error:", e))
        }

        // Record stock movement
        await query(
          `INSERT INTO stock_movements (product_id, point_of_sale_id, movement_type, quantity, reference, notes, created_by)
           VALUES ($1, $2, 'sale', $3, $4, $5, $6)`,
          [item.product_id, order[0].point_of_sale_id, -item.quantity, invoiceNumber, `Vente ${orderNumber}`, session?.id || null]
        ).catch(() => {}) 
      }
    }

    return NextResponse.json(result[0], { status: 201 })
  } catch (error) { console.error(error); return NextResponse.json({ error: "Erreur" }, { status: 500 }) }
}
