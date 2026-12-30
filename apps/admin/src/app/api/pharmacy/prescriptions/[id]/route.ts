import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffRole } from '@/lib/pharmacy-security';
import { deletePrivateFile, parseStoredPaths } from '@/lib/storage';

/**
 * Elimina una solicitud de receta de la base de datos (y su archivo privado en R2/Supabase
 * más la orden preliminar asociada). Restringido estrictamente a `agency_admin`.
 */
export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffRole(['agency_admin']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  try {
    const { id } = await context.params;
    if (!id) {
      return NextResponse.json({ error: 'ID de receta inválido.' }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { data: review, error: fetchErr } = await supabase
      .from('prescriptions_qf_review')
      .select('id, order_id, encrypted_file_path')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr) {
      return NextResponse.json(
        { error: 'No fue posible consultar la receta.' },
        { status: 500 }
      );
    }

    if (!review) {
      return NextResponse.json({ error: 'Solicitud de receta no encontrada.' }, { status: 404 });
    }

    // 1. Limpiar archivo(s) privado(s) en Cloudflare R2 o Supabase Storage (no bloqueante)
    const storedPaths = parseStoredPaths(review.encrypted_file_path);
    for (const filePath of storedPaths) {
      try {
        await deletePrivateFile('prescriptions', filePath);
      } catch (storageErr) {
        console.error('[prescriptions DELETE] Error eliminando archivo privado:', storageErr);
      }
    }

    // 2. Eliminar registro de visación QF
    const { error: deleteReviewErr } = await supabase
      .from('prescriptions_qf_review')
      .delete()
      .eq('id', id);

    if (deleteReviewErr) {
      return NextResponse.json(
        { error: 'No fue posible eliminar la solicitud de receta.' },
        { status: 500 }
      );
    }

    // 3. Eliminar orden preliminar vinculada (si existe) para evitar registros huérfanos
    if (review.order_id) {
      const { error: deleteOrderErr } = await supabase
        .from('pharmacy_orders')
        .delete()
        .eq('id', review.order_id);

      if (deleteOrderErr) {
        console.error('[prescriptions DELETE] Error eliminando orden vinculada:', deleteOrderErr);
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error('[prescriptions DELETE] Error inesperado:', err);
    return NextResponse.json(
      { error: 'Error inesperado al eliminar la receta.' },
      { status: 500 }
    );
  }
}
