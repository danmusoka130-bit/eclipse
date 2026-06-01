import { NextResponse } from "next/server"
import { query, transaction } from "@/lib/db"
import { getSession } from "@/lib/auth"

export async function GET() {
  try {
    const clients = await query(`
      SELECT * FROM privileged_clients 
      ORDER BY name ASC
    `)
    return NextResponse.json(clients)
  } catch (error) {
    console.error("Error fetching privileged clients:", error)
    return NextResponse.json({ error: "Erreur lors de la récupération des clients" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession()
    if (!session || !["super_admin", "manager"].includes(session.role)) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
    }

    const { name, phone, email } = await request.json()
    if (!name) {
      return NextResponse.json({ error: "Le nom est requis" }, { status: 400 })
    }

    const [client] = await query(`
      INSERT INTO privileged_clients (name, phone, email)
      VALUES ($1, $2, $3)
      RETURNING *
    `, [name, phone, email])

    return NextResponse.json(client)
  } catch (error) {
    console.error("Error creating privileged client:", error)
    return NextResponse.json({ error: "Erreur lors de la création du client" }, { status: 500 })
  }
}
