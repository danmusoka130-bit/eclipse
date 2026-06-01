import { NextResponse } from "next/server"
import { query, queryOne } from "@/lib/db"
import { generateRef } from "@/lib/db"
import { getSession } from "@/lib/auth"

export async function GET(request: Request) {
  try {
    const session = await getSession()
    const { searchParams } = new URL(request.url)
    const posId = searchParams.get("posId")
    const sessionId = searchParams.get("sessionId")
    const status = searchParams.get("status")
    let waiterId = searchParams.get("waiterId")
    const date = searchParams.get("date")

    // Security: If user is a waiter, they can only see their own orders
    if (session?.role === "waiter") {
      waiterId = session.id
    }

    let sql = `SELECT o.*, t.table_number, u.full_name as created_by_name, w.full_name as waiter_name, pos.name as pos_name
               FROM orders o
               LEFT JOIN restaurant_tables t ON t.id = o.table_id
               LEFT JOIN users u ON u.id = o.created_by
               LEFT JOIN users w ON w.id = o.waiter_id
               LEFT JOIN points_of_sale pos ON pos.id = o.point_of_sale_id
               WHERE 1=1`
    const params: (string | number)[] = []
    let idx = 1
    if (posId) { sql += ` AND o.point_of_sale_id = $${idx}`; params.push(posId); idx++ }
    if (sessionId) { sql += ` AND o.cash_session_id = $${idx}`; params.push(sessionId); idx++ }
    if (status) { sql += ` AND o.status = $${idx}`; params.push(status); idx++ }
    if (waiterId) { sql += ` AND o.waiter_id = $${idx}`; params.push(waiterId); idx++ }
    if (date) { sql += ` AND DATE(o.created_at) = $${idx}`; params.push(date); idx++ }
    sql += " ORDER BY o.created_at DESC LIMIT 200"
    const orders = await query(sql, params)

    // Fetch items for each order
    for (const order of orders) {
      const items = await query("SELECT * FROM order_items WHERE order_id = $1", [order.id])
      ;(order as Record<string, unknown>).items = items
    }

    return NextResponse.json(orders)
  } catch (error) { console.error(error); return NextResponse.json([]) }
}

export async function POST(request: Request) {
  try {
    const session = await getSession()
    const { 
      pointOfSaleId, tableId, orderType, items, notes, clientName, 
      discount, waiterId, cashSessionId, privilegedClientId 
    } = await request.json()
    if (!pointOfSaleId || !items || items.length === 0) {
      return NextResponse.json({ error: "Commande vide" }, { status: 400 })
    }

    // Determine the cash session to use
    let finalSessionId = cashSessionId
    if (!finalSessionId) {
      // Find the most recent open session for this POS
      const latestSession = await queryOne(
        "SELECT id FROM cash_sessions WHERE point_of_sale_id = $1 AND status = 'open' ORDER BY opened_at DESC LIMIT 1",
        [pointOfSaleId]
      )
      finalSessionId = latestSession?.id || null
    }

    const orderNumber = generateRef("CMD")
    let subtotal = 0

    // Calculate subtotal
    for (const item of items) {
      subtotal += item.quantity * item.unitPrice + (item.optionsTotal || 0)
    }

    // Get tax rate
    const settings = await query("SELECT value FROM settings WHERE key = 'tva_rate'")
    const taxRate = settings[0] ? Number(settings[0].value) / 100 : 0.18
    
    // Apply discount before tax
    const discountAmount = Number(discount) || 0
    const subtotalAfterDiscount = Math.max(0, subtotal - discountAmount)
    const taxAmount = Math.round(subtotalAfterDiscount * taxRate)
    const total = subtotalAfterDiscount + taxAmount

    // Create order
    const orderResult = await query(
      `INSERT INTO orders (order_number, point_of_sale_id, table_id, order_type, subtotal, tax_amount, total, notes, client_name, created_by, discount_amount, waiter_id, cash_session_id, privileged_client_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING *`,
      [orderNumber, pointOfSaleId, tableId || null, orderType || "dine_in", subtotal, taxAmount, total, notes || "", clientName || "", session?.id || null, discountAmount, waiterId || null, finalSessionId, privilegedClientId || null]
    )
    const order = orderResult[0]

    // Create order items and record commissions
    for (const item of items) {
      const itemTotal = item.quantity * item.unitPrice + (item.optionsTotal || 0)
      const orderItemResult = await query(
        `INSERT INTO order_items (order_id, menu_item_id, item_name, quantity, unit_price, options_json, options_total, total)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [order.id, item.menuItemId || null, item.itemName, item.quantity, item.unitPrice,
         JSON.stringify(item.options || []), item.optionsTotal || 0, itemTotal]
      )
      const orderItemId = orderItemResult[0].id

      // Record commission if category has one
      if (item.menuItemId) {
        const itemInfo = await queryOne(
          `SELECT 
            mc.id as menu_category_id, 
            mc.commission_amount as menu_commission,
            pc.id as product_category_id,
            pc.commission_amount as product_commission
           FROM menu_items mi
           LEFT JOIN menu_categories mc ON mc.id = mi.category_id
           LEFT JOIN products p ON p.id = mi.product_id
           LEFT JOIN product_categories pc ON pc.id = p.category_id
           WHERE mi.id = $1`,
          [item.menuItemId]
        )

        if (itemInfo) {
          const menuComm = Number(itemInfo.menu_commission || 0)
          const prodComm = Number(itemInfo.product_commission || 0)
          
          // Use the highest commission found or priority to menu_category
          const commissionPerUnit = menuComm > 0 ? menuComm : prodComm
          
          if (commissionPerUnit > 0) {
            const totalCommission = commissionPerUnit * item.quantity
            await query(
              `INSERT INTO commissions (order_item_id, category_id, amount)
               VALUES ($1, $2, $3)`,
              [orderItemId, itemInfo.menu_category_id || itemInfo.product_category_id, totalCommission]
            )
          }
        }
      }
    }

    // Update table status
    if (tableId) {
      await query("UPDATE restaurant_tables SET status = 'occupied' WHERE id = $1", [tableId])
    }

    return NextResponse.json(order, { status: 201 })
  } catch (error) { console.error(error); return NextResponse.json({ error: "Erreur" }, { status: 500 }) }
}
