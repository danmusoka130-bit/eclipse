import { NextResponse } from "next/server"
import { query, execute } from "@/lib/db"

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params
    const { name, description, sortOrder, commissionAmount, isActive } = await request.json()
    
    await query(
      `UPDATE menu_categories 
       SET name = $1, description = $2, sort_order = $3, commission_amount = $4, is_active = $5
       WHERE id = $6`,
      [name, description, sortOrder, commissionAmount, isActive !== undefined ? isActive : true, id]
    )
    
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: "Erreur lors de la mise à jour" }, { status: 500 })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params
    await execute("DELETE FROM menu_categories WHERE id = $1", [id])
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: "Erreur lors de la suppression" }, { status: 500 })
  }
}
