import { z } from "zod";
import { InvoiceItemType, Role, ServiceStatus, TimelineEntryType } from "@prisma/client";

export const loginSchema = z.object({
  username: z.string().trim().min(1, "Username is required").max(100),
  password: z.string().min(1, "Password is required").max(200),
});

export const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(50)
    .regex(/^[a-zA-Z0-9._-]+$/, "Username may only contain letters, numbers, ., _, -"),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  role: z.nativeEnum(Role).default(Role.USER),
});

export const stockItemSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  category: z.string().trim().min(1).max(100).default("General"),
  quantity: z.coerce.number().int().min(0, "Quantity cannot be negative"),
  price: z.coerce.number().min(0, "Price cannot be negative"),
  description: z.string().trim().max(1000).default(""),
});

export const stockAdjustSchema = z.object({
  stockItemId: z.string().min(1),
  delta: z.coerce.number().int().refine((v) => v !== 0, "Adjustment cannot be zero"),
  note: z.string().trim().max(500).default(""),
});

export const createServiceRecordSchema = z.object({
  ownerName: z.string().trim().min(1, "Owner name is required").max(200),
  ownerAddress: z.string().trim().max(500).default(""),
  ownerContact: z.string().trim().max(100).default(""),
  plate: z.string().trim().min(1, "License plate is required").max(40),
  brand: z.string().trim().max(100).default(""),
  type: z.string().trim().max(100).default(""),
  color: z.string().trim().max(50).default(""),
  status: z.nativeEnum(ServiceStatus).default(ServiceStatus.OQ),
  concern: z.string().trim().max(2000).default(""),
  findings: z.string().trim().max(2000).default(""),
  handled: z.string().trim().max(2000).default(""),
});

export const updateServiceRecordSchema = z.object({
  status: z.nativeEnum(ServiceStatus),
  concern: z.string().trim().max(2000).default(""),
  findings: z.string().trim().max(2000).default(""),
  handled: z.string().trim().max(2000).default(""),
});

export const bulkStatusSchema = z.object({
  ids: z.array(z.string().min(1)).min(1),
  status: z.nativeEnum(ServiceStatus),
});

export const timelineEntrySchema = z.object({
  serviceRecordId: z.string().min(1),
  type: z.nativeEnum(TimelineEntryType),
  description: z.string().trim().min(1, "Description is required").max(500),
  minutes: z.coerce.number().int().min(0).optional(),
  stockItemId: z.string().optional().nullable(),
  quantity: z.coerce.number().int().min(1).default(1),
  unitPrice: z.coerce.number().min(0).default(0),
});

export const standardPriceSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  price: z.coerce.number().min(0, "Price cannot be negative"),
  description: z.string().trim().max(1000).default(""),
  active: z.boolean().default(true),
});

export const invoiceItemInputSchema = z.object({
  type: z.nativeEnum(InvoiceItemType).default(InvoiceItemType.SERVICE),
  description: z.string().trim().min(1, "Item description is required").max(500),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1"),
  unitPrice: z.coerce.number().min(0, "Unit price cannot be negative"),
  stockItemId: z.string().optional().nullable(),
});

export const saveInvoiceSchema = z.object({
  id: z.string().optional(),
  serviceRecordId: z.string().optional().nullable(),
  date: z.string().min(1, "Invoice date is required"),
  customerName: z.string().trim().min(1, "Customer name is required").max(200),
  customerAddress: z.string().trim().max(500).default(""),
  customerContact: z.string().trim().max(100).default(""),
  vehiclePlate: z.string().trim().max(40).default(""),
  vehicleBrand: z.string().trim().max(100).default(""),
  vehicleType: z.string().trim().max(100).default(""),
  vehicleColor: z.string().trim().max(50).default(""),
  notes: z.string().trim().max(2000).default(""),
  discount: z.coerce.number().min(0).default(0),
  tax: z.coerce.number().min(0).default(0),
  items: z.array(invoiceItemInputSchema).min(1, "At least one line item is required"),
});

export const expenseSchema = z.object({
  date: z.string().min(1, "Date is required"),
  category: z.string().trim().min(1).max(100).default("General"),
  description: z.string().trim().min(1, "Description is required").max(500),
  amount: z.coerce.number().positive("Amount must be greater than zero"),
});

export const shopSettingsSchema = z.object({
  name: z.string().trim().min(1, "Shop name is required").max(200),
  street: z.string().trim().max(300).default(""),
  city: z.string().trim().max(100).default(""),
  phone: z.string().trim().max(100).default(""),
  timezone: z.string().trim().min(1).max(100).default("Asia/Jakarta"),
  currency: z.string().trim().min(3).max(10).default("IDR"),
  laborCostPerMin: z.coerce.number().min(0).default(0),
  itemMarkupPct: z.coerce.number().min(0).max(1000).default(20),
  invoicePrefix: z.string().trim().min(1).max(10).default("INV"),
});
