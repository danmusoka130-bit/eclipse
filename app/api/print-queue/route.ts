import { NextResponse } from "next/server"
import { query, queryOne } from "@/lib/db"

// GET: Poll for pending print jobs (used by the PC Agent)
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const status = searchParams.get("status") || "pending"
    
    const jobs = await query(
      "SELECT * FROM print_queue WHERE status = $1 ORDER BY created_at ASC LIMIT 10",
      [status]
    )
    
    return NextResponse.json(jobs)
  } catch (error) {
    console.error("Print Queue GET error:", error)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}

// POST: Add a new print job to the queue
export async function POST(request: Request) {
  try {
    const { jobType, content, printerName, orderId } = await request.json()
    
    const result = await query(
      `INSERT INTO print_queue (job_type, content, printer_name, order_id) 
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [jobType, content, printerName || null, orderId || null]
    )
    
    return NextResponse.json(result[0], { status: 201 })
  } catch (error) {
    console.error("Print Queue POST error:", error)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}

// PATCH: Update job status (used by the PC Agent)
export async function PATCH(request: Request) {
  try {
    const { id, status, errorMessage } = await request.json()
    
    const result = await query(
      `UPDATE print_queue 
       SET status = $1, error_message = $2, processed_at = CURRENT_TIMESTAMP 
       WHERE id = $3 RETURNING *`,
      [status, errorMessage || null, id]
    )
    
    if (result.length === 0) {
      return NextResponse.json({ error: "Job non trouvé" }, { status: 404 })
    }
    
    return NextResponse.json(result[0])
  } catch (error) {
    console.error("Print Queue PATCH error:", error)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}
