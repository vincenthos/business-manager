import React from "react";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatDate, formatRupiah } from "@/lib/format";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { dictionaries } from "@/lib/i18n/dictionaries";

const styles = StyleSheet.create({
  page: { padding: 32, fontSize: 10, fontFamily: "Helvetica", color: "#111827" },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 20, borderBottomWidth: 1, borderBottomColor: "#d1d5db", paddingBottom: 12 },
  shopName: { fontSize: 16, fontWeight: "bold", marginBottom: 4 },
  title: { fontSize: 14, fontWeight: "bold", textAlign: "right" },
  meta: { textAlign: "right", color: "#4b5563", marginTop: 2 },
  grid: { flexDirection: "row", justifyContent: "space-between", marginBottom: 16 },
  box: { width: "48%" },
  label: { fontSize: 8, color: "#6b7280", textTransform: "uppercase", marginBottom: 4 },
  tableHeader: { flexDirection: "row", backgroundColor: "#f3f4f6", padding: 6, fontWeight: "bold", borderTopWidth: 1, borderBottomWidth: 1, borderColor: "#d1d5db" },
  tableRow: { flexDirection: "row", padding: 6, borderBottomWidth: 1, borderBottomColor: "#e5e7eb" },
  colDesc: { width: "48%" },
  colQty: { width: "12%", textAlign: "right" },
  colPrice: { width: "20%", textAlign: "right" },
  colTotal: { width: "20%", textAlign: "right" },
  totals: { marginTop: 14, alignItems: "flex-end" },
  totalRow: { flexDirection: "row", width: 220, justifyContent: "space-between", paddingVertical: 2 },
  grandTotal: { flexDirection: "row", width: 220, justifyContent: "space-between", paddingVertical: 6, marginTop: 4, borderTopWidth: 1, borderTopColor: "#111827", fontWeight: "bold", fontSize: 12 },
  notes: { marginTop: 20, paddingTop: 10, borderTopWidth: 1, borderTopColor: "#e5e7eb", color: "#374151" },
});

export interface InvoicePdfData {
  invoiceNumber: string;
  status: string;
  date: Date | string;
  shopName: string;
  shopStreet: string;
  shopCity: string;
  shopPhone: string;
  customerName: string;
  customerAddress: string;
  customerContact: string;
  vehiclePlate: string;
  vehicleBrand: string;
  vehicleType: string;
  vehicleColor: string;
  notes: string;
  subtotal: number | string | { toString(): string };
  discount: number | string | { toString(): string };
  tax: number | string | { toString(): string };
  total: number | string | { toString(): string };
  items: Array<{
    id: string;
    description: string;
    quantity: number | string | { toString(): string };
    unitPrice: number | string | { toString(): string };
    total: number | string | { toString(): string };
  }>;
}

export function InvoicePdfDocument({ invoice, t = dictionaries.en }: { invoice: InvoicePdfData; t?: Dictionary }) {
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.shopName}>{invoice.shopName}</Text>
            {invoice.shopStreet ? <Text>{invoice.shopStreet}</Text> : null}
            {invoice.shopCity ? <Text>{invoice.shopCity}</Text> : null}
            {invoice.shopPhone ? <Text>{t.pdf.telLabel} {invoice.shopPhone}</Text> : null}
          </View>
          <View>
            <Text style={styles.title}>{t.pdf.invoice}</Text>
            <Text style={styles.meta}>{invoice.invoiceNumber}</Text>
            <Text style={styles.meta}>{t.pdf.dateLabel} {formatDate(invoice.date, undefined, t.locale)}</Text>
            <Text style={styles.meta}>{t.pdf.statusLabel} {t.status.invoice[invoice.status as keyof typeof t.status.invoice] ?? invoice.status}</Text>
          </View>
        </View>

        <View style={styles.grid}>
          <View style={styles.box}>
            <Text style={styles.label}>{t.pdf.customer}</Text>
            <Text>{invoice.customerName}</Text>
            {invoice.customerAddress ? <Text>{invoice.customerAddress}</Text> : null}
            {invoice.customerContact ? <Text>{invoice.customerContact}</Text> : null}
          </View>
          <View style={styles.box}>
            <Text style={styles.label}>{t.pdf.vehicle}</Text>
            <Text>{invoice.vehiclePlate || "-"}</Text>
            <Text>{[invoice.vehicleBrand, invoice.vehicleType].filter(Boolean).join(" ")}</Text>
            {invoice.vehicleColor ? <Text>{t.pdf.colorLabel} {invoice.vehicleColor}</Text> : null}
          </View>
        </View>

        <View style={styles.tableHeader}>
          <Text style={styles.colDesc}>{t.pdf.headers.description}</Text>
          <Text style={styles.colQty}>{t.pdf.headers.qty}</Text>
          <Text style={styles.colPrice}>{t.pdf.headers.unitPrice}</Text>
          <Text style={styles.colTotal}>{t.pdf.headers.total}</Text>
        </View>

        {invoice.items.map((item) => (
          <View key={item.id} style={styles.tableRow}>
            <Text style={styles.colDesc}>{item.description}</Text>
            <Text style={styles.colQty}>{Number(item.quantity)}</Text>
            <Text style={styles.colPrice}>{formatRupiah(item.unitPrice, "IDR", t.locale)}</Text>
            <Text style={styles.colTotal}>{formatRupiah(item.total, "IDR", t.locale)}</Text>
          </View>
        ))}

        <View style={styles.totals}>
          <View style={styles.totalRow}>
            <Text>{t.pdf.subtotal}</Text>
            <Text>{formatRupiah(invoice.subtotal, "IDR", t.locale)}</Text>
          </View>
          {Number(invoice.discount) > 0 ? (
            <View style={styles.totalRow}>
              <Text>{t.pdf.discount}</Text>
              <Text>-{formatRupiah(invoice.discount, "IDR", t.locale)}</Text>
            </View>
          ) : null}
          {Number(invoice.tax) > 0 ? (
            <View style={styles.totalRow}>
              <Text>{t.pdf.tax}</Text>
              <Text>{formatRupiah(invoice.tax, "IDR", t.locale)}</Text>
            </View>
          ) : null}
          <View style={styles.grandTotal}>
            <Text>{t.pdf.total}</Text>
            <Text>{formatRupiah(invoice.total, "IDR", t.locale)}</Text>
          </View>
        </View>

        {invoice.notes ? (
          <View style={styles.notes}>
            <Text style={styles.label}>{t.pdf.notes}</Text>
            <Text>{invoice.notes}</Text>
          </View>
        ) : null}
      </Page>
    </Document>
  );
}
