import { NextResponse } from "next/server"
import { query } from "@/lib/db"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const type = searchParams.get("type") || "daily"
  const from = searchParams.get("from")
  const to = searchParams.get("to")
  const posId = searchParams.get("posId")
  const sessionId = searchParams.get("sessionId")

  try {
    let dateFilter = ""
    let posFilter = ""
    const params: (string | null)[] = []
    let paramIdx = 1

    // If sessionId is provided, it takes precedence over from/to/posId
    let sessionData: any = null
    if (sessionId && sessionId !== "all") {
      const [session] = await query(
        "SELECT opened_at, closed_at, point_of_sale_id FROM cash_sessions WHERE id = $1",
        [sessionId]
      )
      sessionData = session
    }

    if (sessionData) {
      dateFilter = ` AND o.created_at >= $${paramIdx} AND o.created_at <= $${paramIdx + 1}`
      params.push(sessionData.opened_at)
      params.push(sessionData.closed_at || new Date().toISOString())
      paramIdx += 2

      posFilter = ` AND o.point_of_sale_id = $${paramIdx}`
      params.push(sessionData.point_of_sale_id)
      paramIdx++
    } else {
      if (from) {
        dateFilter += ` AND o.created_at >= $${paramIdx}::date`
        params.push(from)
        paramIdx++
      }
      if (to) {
        dateFilter += ` AND o.created_at <= ($${paramIdx}::date + interval '1 day')`
        params.push(to)
        paramIdx++
      }

      if (posId && posId !== "all") {
        posFilter = ` AND o.point_of_sale_id = $${paramIdx}`
        params.push(posId)
        paramIdx++
      }
    }

    if (type === "daily") {
      const sales = await query(
        `SELECT
          DATE(o.created_at) as date,
          COUNT(*) as total_orders,
          COALESCE(SUM(o.total), 0) as total_sales,
          COALESCE(SUM(CASE WHEN p.payment_method = 'cash' THEN p.amount_cash ELSE 0 END), 0) as cash_sales,
          COALESCE(SUM(CASE WHEN p.payment_method = 'mobile_money' THEN p.amount_mobile ELSE 0 END), 0) as mobile_sales,
          COALESCE(SUM(CASE WHEN p.payment_method = 'card' THEN p.amount_card ELSE 0 END), 0) as card_sales
        FROM orders o
        LEFT JOIN payments p ON p.order_id = o.id
        WHERE o.status != 'cancelled'${dateFilter}${posFilter}
        GROUP BY DATE(o.created_at)
        ORDER BY date DESC
        LIMIT 30`,
        params
      )
      return NextResponse.json({ sales })
    }

    if (type === "products" || type === "session_items") {
      const limit = type === "session_items" ? 1000 : 20;
      const products = await query(
        `SELECT
          oi.item_name,
          SUM(oi.quantity) as total_qty,
          SUM(oi.total) as total_revenue
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        WHERE o.status != 'cancelled'${dateFilter}${posFilter}
        GROUP BY oi.item_name
        ORDER BY total_qty DESC
        LIMIT ${limit}`,
        params
      )
      return NextResponse.json({ products })
    }

    if (type === "waiters") {
      const waiters = await query(
        `SELECT
          w.full_name as waiter_name,
          COUNT(o.id) as total_orders,
          SUM(o.total) as total_sales,
          AVG(o.total) as avg_order_value
        FROM orders o
        JOIN users w ON w.id = o.waiter_id
        WHERE o.status != 'cancelled'${dateFilter}${posFilter}
        GROUP BY w.id, w.full_name
        ORDER BY total_sales DESC`,
        params
      )
      return NextResponse.json({ waiters })
    }

    if (type === "commissions") {
      const commissions = await query(
        `SELECT
          COALESCE(mc.name, pc.name, 'Sans catégorie') as category_name,
          SUM(c.amount) as total_commission,
          COUNT(c.id) as sales_count,
          SUM(oi.quantity) as total_qty
        FROM commissions c
        LEFT JOIN menu_categories mc ON mc.id = c.category_id
        LEFT JOIN product_categories pc ON pc.id = c.category_id
        JOIN order_items oi ON oi.id = c.order_item_id
        JOIN orders o ON o.id = oi.order_id
        WHERE o.status != 'cancelled'${dateFilter}${posFilter}
        GROUP BY COALESCE(mc.name, pc.name, 'Sans catégorie')
        ORDER BY total_commission DESC`,
        params
      )
      return NextResponse.json({ commissions })
    }

    if (type === "expenses") {
      let expenseFilter = ""
      const expParams: any[] = []
      let expIdx = 1

      if (sessionData) {
        expenseFilter = ` AND created_at >= $${expIdx} AND created_at <= $${expIdx + 1}`
        expParams.push(sessionData.opened_at)
        expParams.push(sessionData.closed_at || new Date().toISOString())
        expIdx += 2
        
        expenseFilter += ` AND point_of_sale_id = $${expIdx}`
        expParams.push(sessionData.point_of_sale_id)
      } else {
        if (from) {
          expenseFilter += ` AND created_at >= $${expIdx}::date`
          expParams.push(from)
          expIdx++
        }
        if (to) {
          expenseFilter += ` AND created_at <= ($${expIdx}::date + interval '1 day')`
          expParams.push(to)
          expIdx++
        }
        if (posId && posId !== "all") {
          expenseFilter += ` AND point_of_sale_id = $${expIdx}`
          expParams.push(posId)
        }
      }

      const expenses = await query(
        `SELECT
          category,
          COUNT(*) as count,
          SUM(amount) as total
        FROM expenses
        WHERE 1=1 ${expenseFilter}
        GROUP BY category
        ORDER BY total DESC`,
        expParams
      )
      return NextResponse.json({ expenses })
    }

    if (type === "summary") {
      const [totalSales] = await query(
        `SELECT
          COALESCE(SUM(total), 0) as total,
          COUNT(*) as order_count
        FROM orders o
        WHERE status != 'cancelled'${dateFilter}${posFilter}`,
        params
      )

      let expenseFilter = ""
      const expParams: any[] = []
      let expIdx = 1
      if (sessionData) {
        expenseFilter = ` AND created_at >= $${expIdx} AND created_at <= $${expIdx + 1} AND point_of_sale_id = $${expIdx + 2}`
        expParams.push(sessionData.opened_at, sessionData.closed_at || new Date().toISOString(), sessionData.point_of_sale_id)
      } else {
        if (from) {
          expenseFilter += ` AND created_at >= $${expIdx}::date`
          expParams.push(from)
          expIdx++
        }
        if (to) {
          expenseFilter += ` AND created_at <= ($${expIdx}::date + interval '1 day')`
          expParams.push(to)
          expIdx++
        }
        if (posId && posId !== "all") {
          expenseFilter += ` AND point_of_sale_id = $${expIdx}`
          expParams.push(posId)
        }
      }

      const [totalExpenses] = await query(
        `SELECT COALESCE(SUM(amount), 0) as total FROM expenses
        WHERE 1=1 ${expenseFilter}`,
        expParams
      )
      const topItems = await query(
        `SELECT oi.item_name, SUM(oi.quantity) as qty, SUM(oi.total) as revenue
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        WHERE o.status != 'cancelled'${dateFilter}${posFilter}
        GROUP BY oi.item_name
        ORDER BY qty DESC LIMIT 5`,
        params
      )
      const hourlyDistribution = await query(
        `SELECT
          EXTRACT(HOUR FROM o.created_at) as hour,
          COUNT(*) as orders,
          COALESCE(SUM(o.total), 0) as revenue
        FROM orders o
        WHERE o.status != 'cancelled'${dateFilter}${posFilter}
        GROUP BY EXTRACT(HOUR FROM o.created_at)
        ORDER BY hour`,
        params
      )

      return NextResponse.json({
        totalSales: totalSales?.total || 0,
        orderCount: totalSales?.order_count || 0,
        totalExpenses: totalExpenses?.total || 0,
        profit: Number(totalSales?.total || 0) - Number(totalExpenses?.total || 0),
        topItems,
        hourlyDistribution,
      })
    }

    return NextResponse.json({ error: "Type invalide" }, { status: 400 })
  } catch (error) {
    console.error("Reports error:", error)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}
