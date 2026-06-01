import { NextResponse } from "next/server"
import { query } from "@/lib/db"
import { generateRef } from "@/lib/db"
import { getSession } from "@/lib/auth"

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const posId = searchParams.get("posId")
    const status = searchParams.get("status")
    
    let sql = `
      SELECT c.*, o.order_number, o.total as order_total,
             pos.name as point_of_sale_name,
             u.full_name as created_by_name
      FROM credits c
      JOIN orders o ON o.id = c.order_id
      LEFT JOIN points_of_sale pos ON pos.id = c.point_of_sale_id
      LEFT JOIN users u ON u.id = c.created_by
      WHERE 1=1
    `
    const params: string[] = []
    let paramIndex = 1

    if (posId) {
      sql += ` AND c.point_of_sale_id = $${paramIndex}`
      params.push(posId)
      paramIndex++
    }

    if (status) {
      sql += ` AND c.status = $${paramIndex}`
      params.push(status)
      paramIndex++
    }

    sql += " ORDER BY c.created_at DESC LIMIT 200"
    
    return NextResponse.json(await query(sql, params))
  } catch (error) {
    console.error("Credits GET error:", error)
    return NextResponse.json([])
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession()
    const { orderId, clientName, clientPhone, dueDate, notes } = await request.json()

    if (!orderId || !clientName) {
      return NextResponse.json({ error: "Commande et nom client requis" }, { status: 400 })
    }

    // Get order details
    const orderResult = await query("SELECT * FROM orders WHERE id = $1", [orderId])
    if (!orderResult[0]) {
      return NextResponse.json({ error: "Commande introuvable" }, { status: 404 })
    }

    const order = orderResult[0]
    const creditRef = generateRef("CRED")

    // Create credit record
    const result = await query(
      `INSERT INTO credits (order_id, point_of_sale_id, credit_reference, client_name, client_phone, total_amount, remaining_amount, due_date, notes, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [orderId, order.point_of_sale_id, creditRef, clientName, clientPhone || null, Number(order.total), Number(order.total), dueDate || null, notes || null, session?.id || null]
    )

    // Update order status to indicate it's a credit sale
    await query("UPDATE orders SET status = 'credit', updated_at = NOW() WHERE id = $1", [orderId])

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
          [item.quantity, item.product_id, order.point_of_sale_id]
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
              order.point_of_sale_id, 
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
          [item.product_id, order.point_of_sale_id, -item.quantity, creditRef, `Vente a credit ${order.order_number}`, session?.id || null]
        ).catch(() => {}) 
      }
    }

    return NextResponse.json(result[0], { status: 201 })
  } catch (error) {
    console.error("Credits POST error:", error)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}
