import { NextRequest, NextResponse } from "next/server"
import { getSessionFromRequest, mintSupabaseJwt } from "@/lib/server-auth"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const session = await getSessionFromRequest(request)
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 401 })
  }
  const supabaseJwt = await mintSupabaseJwt({
    uid: session.uid,
    usr: session.usr,
    rid: session.rid,
    rname: session.rname,
    schema: session.schema,
  })
  return NextResponse.json({
    authenticated: true,
    supabaseJwt,
    user: {
      id: session.uid,
      username: session.usr,
      roleId: session.rid,
      roleName: session.rname,
      schema: session.schema,
    },
  })
}
