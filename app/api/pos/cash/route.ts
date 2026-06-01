import { NextResponse } from "next/server"
import { query, queryOne, generateRef } from "@/lib/db"
import { getSession } from "@/lib/auth"

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const posId = searchParams.get("posId")
    let sql = `SELECT cs.*, pos.name as pos_name, u1.full_name as opened_by_name, u2.full_name as closed_by_name
               FROM cash_sessions cs
               LEFT JOIN points_of_sale pos ON pos.id = cs.point_of_sale_id
               LEFT JOIN users u1 ON u1.id = cs.opened_by
               LEFT JOIN users u2 ON u2.id = cs.closed_by`
    const params: string[] = []
    if (posId) { sql += " WHERE cs.point_of_sale_id = $1"; params.push(posId) }
    sql += " ORDER BY cs.opened_at DESC LIMIT 50"
    return NextResponse.json(await query(sql, params))
  } catch (error) { console.error(error); return NextResponse.json([]) }
}

export async function POST(request: Request) {
  try {
    const session = await getSession()
    const body = await request.json()
    const { pointOfSaleId, action, openingAmount, closingAmount, sessionId, openedAt } = body

    if (action === "open") {
      const { openedAt } = body
      
      // Check if there's already an open session ONLY IF NOT ADMIN or if same date?
      // For now, let's just allow it but warn or log. 
      // The user wants to be able to open even if another is open.
      if (session?.role !== "super_admin" && session?.role !== "manager") {
        const existing = await queryOne("SELECT id FROM cash_sessions WHERE point_of_sale_id = $1 AND status = 'open'", [pointOfSaleId])
        if (existing) return NextResponse.json({ error: "Une caisse est deja ouverte pour ce POS. Seul un administrateur peut en ouvrir une autre." }, { status: 400 })
      }

      const result = await query(
        "INSERT INTO cash_sessions (point_of_sale_id, opened_by, opening_amount, opened_at) VALUES ($1, $2, $3, COALESCE($4, NOW())) RETURNING *",
        [pointOfSaleId, session?.id || null, openingAmount || 0, openedAt || null]
      )
      return NextResponse.json(result[0], { status: 201 })
    }

    if (action === "close") {
      if (!sessionId) return NextResponse.json({ error: "Session ID requis" }, { status: 400 })
      
      // Fetch session info before closing to get accurate totals
      const sessionData = await queryOne(
        "SELECT point_of_sale_id, total_sales, total_cash, total_mobile, total_card FROM cash_sessions WHERE id = $1",
        [sessionId]
      )
      
      if (!sessionData) return NextResponse.json({ error: "Session introuvable" }, { status: 404 })

      await query(
        "UPDATE cash_sessions SET status = 'closed', closed_by = $1, closing_amount = $2, closed_at = NOW() WHERE id = $3",
        [session?.id || null, closingAmount || 0, sessionId]
      )

      // Record in accounting journal as an aggregated entry
      if (Number(sessionData.total_sales) > 0) {
        const ref = generateRef("CLOS")
        const description = `Clôture de caisse (Session: ${sessionId.substring(0, 8)}) - Total Ventes: ${Number(sessionData.total_sales).toLocaleString()} CDF (Espèces: ${Number(sessionData.total_cash).toLocaleString()}, Mobile: ${Number(sessionData.total_mobile).toLocaleString()}, Carte: ${Number(sessionData.total_card).toLocaleString()})`
        
        await query(
          `INSERT INTO accounting_entries (entry_date, reference, description, entry_type, debit, credit, point_of_sale_id, related_id, created_by)
           VALUES (CURRENT_DATE, $1, $2, 'revenue', 0, $3, $4, $5, $6)`,
          [
            ref, 
            description, 
            Number(sessionData.total_sales), 
            sessionData.point_of_sale_id, 
            sessionId, 
            session?.id || null
          ]
        ).catch(e => console.error("Accounting entry error:", e))
      }

      return NextResponse.json({ success: true })
    }

    return NextResponse.json({ error: "Action non reconnue" }, { status: 400 })
  } catch (error) { console.error(error); return NextResponse.json({ error: "Erreur" }, { status: 500 }) }
}
