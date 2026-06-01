import { NextResponse } from "next/server"
import { query, execute } from "@/lib/db"
import { getSession } from "@/lib/auth"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const [client] = await query(`
      SELECT * FROM privileged_clients WHERE id = $1
    `, [id])

    if (!client) {
      return NextResponse.json({ error: "Client non trouvé" }, { status: 404 })
    }

    return NextResponse.json(client)
  } catch (error) {
    console.error("Error fetching privileged client:", error)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const session = await getSession()
    if (!session || !["super_admin", "manager"].includes(session.role)) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
    }

    const { name, phone, email } = await request.json()
    if (!name) {
      return NextResponse.json({ error: "Le nom est requis" }, { status: 400 })
    }

    const [client] = await query(`
      UPDATE privileged_clients
      SET name = $1, phone = $2, email = $3, updated_at = NOW()
      WHERE id = $4
      RETURNING *
    `, [name, phone, email, id])

    if (!client) {
      return NextResponse.json({ error: "Client non trouvé" }, { status: 404 })
    }

    return NextResponse.json(client)
  } catch (error) {
    console.error("Error updating privileged client:", error)
    return NextResponse.json({ error: "Erreur lors de la mise à jour" }, { status: 500 })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const session = await getSession()
    if (!session || !["super_admin", "manager"].includes(session.role)) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
    }

    await execute(`
      DELETE FROM privileged_clients WHERE id = $1
    `, [id])

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting privileged client:", error)
    return NextResponse.json({ error: "Erreur lors de la suppression" }, { status: 500 })
  }
}
