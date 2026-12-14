import { NextRequest, NextResponse } from "next/server"
import { getSessionFromRequest } from "@/lib/server-auth"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const session = await getSessionFromRequest(request)
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 401 })
  }
  return NextResponse.json({
    authenticated: true,
    user: {
      id: session.uid,
      username: session.usr,
      roleId: session.rid,
      roleName: session.rname,
      schema: session.schema,
    },
  })
}
