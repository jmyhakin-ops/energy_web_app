import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { sanitizeDbSchema } from '@/lib/supabase'
import { requireAuthenticatedApi } from '@/lib/server-auth'

function getRolesDb(schema = 'public') {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (!supabaseUrl || !supabaseServiceKey) return null
    return createClient(supabaseUrl, supabaseServiceKey, { db: { schema: sanitizeDbSchema(schema) } })
}

// GET - Fetch all roles from database (authenticated)
export async function GET(request: NextRequest) {
    try {
        const auth = await requireAuthenticatedApi(request)
        if (!auth.ok) {
            return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
        }

        const schema = sanitizeDbSchema(request.headers.get('x-db-schema') || auth.session.schema)
        const supabase = getRolesDb(schema)
        if (!supabase) {
            return NextResponse.json({
                success: true,
                data: [
                    { role_id: 1, role_name: 'Admin' },
                    { role_id: 2, role_name: 'Pump Attendant' },
                    { role_id: 3, role_name: 'Manager' },
                    { role_id: 4, role_name: 'Supervisor' },
                    { role_id: 5, role_name: 'Super Admin' },
                ],
                message: 'Using default roles (database not configured)'
            })
        }

        const { data, error } = await supabase
            .from('user_roles')
            .select('*')
            .order('role_id')

        if (error) {
            console.error('Error fetching roles:', error)
            return NextResponse.json({ success: false, error: 'Failed to load roles' }, { status: 500 })
        }

        return NextResponse.json({ success: true, data })

    } catch {
        return NextResponse.json({ success: false, error: 'Failed to fetch roles' }, { status: 500 })
    }
}

// POST - Create a new role (Admin required)
export async function POST(request: NextRequest) {
    try {
        const auth = await requireAuthenticatedApi(request, { requireAdmin: true })
        if (!auth.ok) {
            return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
        }

        const body = await request.json()
        const { role_name } = body
        const cleanRoleName = String(role_name || '').trim()

        if (!cleanRoleName) {
            return NextResponse.json({ success: false, error: 'Role name is required' }, { status: 400 })
        }

        const schema = sanitizeDbSchema(request.headers.get('x-db-schema') || auth.session.schema)
        const supabase = getRolesDb(schema)
        if (!supabase) {
            return NextResponse.json({ success: false, error: 'Database not configured' }, { status: 500 })
        }

        // Check if role already exists
        const { data: existing } = await supabase
            .from('user_roles')
            .select('role_id')
            .eq('role_name', cleanRoleName)
            .maybeSingle()

        if (existing) {
            return NextResponse.json({ success: false, error: 'Role already exists' }, { status: 400 })
        }

        const { data, error } = await supabase
            .from('user_roles')
            .insert([{ role_name: cleanRoleName }])
            .select()
            .single()

        if (error) {
            console.error('Error creating role:', error)
            return NextResponse.json({ success: false, error: error.message }, { status: 500 })
        }

        return NextResponse.json({ success: true, data, message: 'Role created successfully' })

    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error'
        console.error('API Error:', error)
        return NextResponse.json({ success: false, error: errorMessage }, { status: 500 })
    }
}

// PUT - Update a role (Admin required)
export async function PUT(request: NextRequest) {
    try {
        const auth = await requireAuthenticatedApi(request, { requireAdmin: true })
        if (!auth.ok) {
            return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
        }

        const body = await request.json()
        const { role_id, role_name } = body

        if (!role_id || !role_name) {
            return NextResponse.json({ success: false, error: 'Role ID and name are required' }, { status: 400 })
        }

        // Prevent editing Super Admin role
        if (role_id === 1 || role_id === 5) {
            return NextResponse.json({ success: false, error: 'Cannot modify core system Admin role' }, { status: 403 })
        }

        const schema = sanitizeDbSchema(request.headers.get('x-db-schema') || auth.session.schema)
        const supabase = getRolesDb(schema)
        if (!supabase) {
            return NextResponse.json({ success: false, error: 'Database not configured' }, { status: 500 })
        }

        const { data, error } = await supabase
            .from('user_roles')
            .update({ role_name: role_name as string })
            .eq('role_id', role_id as number)
            .select()
            .single()

        if (error) {
            console.error('Error updating role:', error)
            return NextResponse.json({ success: false, error: error.message }, { status: 500 })
        }

        return NextResponse.json({ success: true, data, message: 'Role updated successfully' })

    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error'
        console.error('API Error:', error)
        return NextResponse.json({ success: false, error: errorMessage }, { status: 500 })
    }
}

// DELETE - Delete a role (only non-system roles, Admin required)
export async function DELETE(request: NextRequest) {
    try {
        const auth = await requireAuthenticatedApi(request, { requireAdmin: true })
        if (!auth.ok) {
            return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
        }

        const { searchParams } = new URL(request.url)
        const roleId = searchParams.get('role_id')

        if (!roleId) {
            return NextResponse.json({ success: false, error: 'Role ID is required' }, { status: 400 })
        }

        const roleIdNum = parseInt(roleId)

        // Prevent deleting system roles (1-5)
        if (roleIdNum <= 5) {
            return NextResponse.json({
                success: false,
                error: 'Cannot delete system roles. Only custom roles can be deleted.'
            }, { status: 403 })
        }

        const schema = sanitizeDbSchema(request.headers.get('x-db-schema') || auth.session.schema)
        const supabase = getRolesDb(schema)
        if (!supabase) {
            return NextResponse.json({ success: false, error: 'Database not configured' }, { status: 500 })
        }

        // Check if any users have this role
        const { data: usersWithRole } = await supabase
            .from('users_new')
            .select('user_id')
            .eq('role_id', roleIdNum)
            .limit(1)

        if (usersWithRole && usersWithRole.length > 0) {
            return NextResponse.json({
                success: false,
                error: 'Cannot delete role. Users are assigned to this role.'
            }, { status: 400 })
        }

        const { error } = await supabase
            .from('user_roles')
            .delete()
            .eq('role_id', roleIdNum)

        if (error) {
            console.error('Error deleting role:', error)
            return NextResponse.json({ success: false, error: error.message }, { status: 500 })
        }

        return NextResponse.json({ success: true, message: 'Role deleted successfully' })

    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error'
        console.error('API Error:', error)
        return NextResponse.json({ success: false, error: errorMessage }, { status: 500 })
    }
}
