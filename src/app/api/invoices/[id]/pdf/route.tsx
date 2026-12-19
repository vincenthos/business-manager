import React from "react";
import { NextRequest, NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { AppError, getErrorMessage, getErrorStatusCode } from "@/lib/errors";
import { getInvoice } from "@/services/invoice.service";
import { InvoicePdfDocument } from "@/lib/pdf/invoice-document";
import { getDictionary } from "@/lib/i18n/locale";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requirePermission("invoice:manage");
    const { id } = await context.params;
    const invoice = await getInvoice(id);
    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
    }

    await logAudit({
      userId: actor.id,
      ip: actor.ip,
      action: "INVOICE_PDF_DOWNLOADED",
      entityType: "Invoice",
      entityId: invoice.id,
      metadata: { invoiceNumber: invoice.invoiceNumber, status: invoice.status },
    });

    const dict = await getDictionary();
    const buffer = await renderToBuffer(<InvoicePdfDocument invoice={invoice} t={dict} />);
    const filename = `${invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("PDF generation error:", err);
    return NextResponse.json(
      { error: getErrorMessage(err) },
      { status: getErrorStatusCode(err) }
    );
  }
}
