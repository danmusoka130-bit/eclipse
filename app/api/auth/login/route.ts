import { NextResponse } from "next/server"
import { loginUser, loginWaiterByPin } from "@/lib/auth"

export async function POST(request: Request) {
  try {
    const { email, password, pin } = await request.json()
    
    if (pin) {
      const user = await loginWaiterByPin(pin)
      if (!user) {
        return NextResponse.json({ error: "Code PIN invalide" }, { status: 401 })
      }
      return NextResponse.json({ user })
    }

    if (!email || !password) {
      return NextResponse.json({ error: "Email et mot de passe requis" }, { status: 400 })
    }
    const user = await loginUser(email, password)
    if (!user) {
      return NextResponse.json({ error: "Identifiants invalides" }, { status: 401 })
    }
    return NextResponse.json({ user })
  } catch (error) {
    console.error("Login error:", error)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}
