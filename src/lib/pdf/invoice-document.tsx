import React from "react";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatDate, formatRupiah } from "@/lib/format";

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
    quantity: number;
    unitPrice: number | string | { toString(): string };
    total: number | string | { toString(): string };
  }>;
}

export function InvoicePdfDocument({ invoice }: { invoice: InvoicePdfData }) {
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.shopName}>{invoice.shopName}</Text>
            {invoice.shopStreet ? <Text>{invoice.shopStreet}</Text> : null}
            {invoice.shopCity ? <Text>{invoice.shopCity}</Text> : null}
            {invoice.shopPhone ? <Text>Tel: {invoice.shopPhone}</Text> : null}
          </View>
          <View>
            <Text style={styles.title}>INVOICE</Text>
            <Text style={styles.meta}>{invoice.invoiceNumber}</Text>
            <Text style={styles.meta}>Date: {formatDate(invoice.date)}</Text>
            <Text style={styles.meta}>Status: {invoice.status}</Text>
          </View>
        </View>

        <View style={styles.grid}>
          <View style={styles.box}>
            <Text style={styles.label}>Customer</Text>
            <Text>{invoice.customerName}</Text>
            {invoice.customerAddress ? <Text>{invoice.customerAddress}</Text> : null}
            {invoice.customerContact ? <Text>{invoice.customerContact}</Text> : null}
          </View>
          <View style={styles.box}>
            <Text style={styles.label}>Vehicle</Text>
            <Text>{invoice.vehiclePlate || "-"}</Text>
            <Text>{[invoice.vehicleBrand, invoice.vehicleType].filter(Boolean).join(" ")}</Text>
            {invoice.vehicleColor ? <Text>Color: {invoice.vehicleColor}</Text> : null}
          </View>
        </View>

        <View style={styles.tableHeader}>
          <Text style={styles.colDesc}>Description</Text>
          <Text style={styles.colQty}>Qty</Text>
          <Text style={styles.colPrice}>Unit Price</Text>
          <Text style={styles.colTotal}>Total</Text>
        </View>

        {invoice.items.map((item) => (
          <View key={item.id} style={styles.tableRow}>
            <Text style={styles.colDesc}>{item.description}</Text>
            <Text style={styles.colQty}>{item.quantity}</Text>
            <Text style={styles.colPrice}>{formatRupiah(item.unitPrice)}</Text>
            <Text style={styles.colTotal}>{formatRupiah(item.total)}</Text>
          </View>
        ))}

        <View style={styles.totals}>
          <View style={styles.totalRow}>
            <Text>Subtotal</Text>
            <Text>{formatRupiah(invoice.subtotal)}</Text>
          </View>
          {Number(invoice.discount) > 0 ? (
            <View style={styles.totalRow}>
              <Text>Discount</Text>
              <Text>-{formatRupiah(invoice.discount)}</Text>
            </View>
          ) : null}
          {Number(invoice.tax) > 0 ? (
            <View style={styles.totalRow}>
              <Text>Tax</Text>
              <Text>{formatRupiah(invoice.tax)}</Text>
            </View>
          ) : null}
          <View style={styles.grandTotal}>
            <Text>Total</Text>
            <Text>{formatRupiah(invoice.total)}</Text>
          </View>
        </View>

        {invoice.notes ? (
          <View style={styles.notes}>
            <Text style={styles.label}>Notes</Text>
            <Text>{invoice.notes}</Text>
          </View>
        ) : null}
      </Page>
    </Document>
  );
}
