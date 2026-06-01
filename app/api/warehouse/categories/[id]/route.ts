import { NextResponse } from "next/server"
import { execute } from "@/lib/db"

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const { name, description, commissionAmount } = await request.json()
    await execute("UPDATE product_categories SET name=$1, description=$2, commission_amount=$3 WHERE id=$4", [name, description, commissionAmount || 0, id])
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: "Erreur" }, { status: 500 })
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    await execute("DELETE FROM product_categories WHERE id = $1", [id])
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: "Erreur" }, { status: 500 })
  }
}
