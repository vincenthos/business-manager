import { z } from "zod";
import { InvoiceItemType, Role, ServiceStatus, StockKind, StockQuality, TimelineEntryType } from "@prisma/client";

/**
 * Required numeric input that rejects empty strings instead of silently
 * coercing "" to 0 (z.coerce.number("") === 0 is a footgun in our forms).
 * Accepts numbers or non-empty numeric strings; checks live on the inner schema.
 */
function requiredNumber(inner: z.ZodNumber) {
  return z
    .union([z.number(), z.string().trim().min(1, "This field is required")])
    .transform((v) => Number(v))
    .pipe(inner);
}

/** `YYYY-MM-DD` that is also a real calendar date (rejects 2026-02-30 etc.). */
const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
  .refine((v) => {
    const d = new Date(`${v}T00:00:00.000Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, "Invalid calendar date");

/** bcrypt silently truncates at 72 bytes — reject longer passwords instead. */
const hasPasswordByteLengthOk = (v: string) =>
  new TextEncoder().encode(v).length <= 72;

export const loginSchema = z.object({
  username: z.string().trim().min(1, "Username is required").max(100),
  password: z.string().min(1, "Password is required").max(200),
});

export const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Username must be at least 3 characters")
    .max(50)
    .regex(/^[a-z0-9._-]+$/, "Username may only contain letters, numbers, ., _, -"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(200)
    .refine(hasPasswordByteLengthOk, "Password must be at most 72 bytes"),
  role: z.nativeEnum(Role).default(Role.MECHANIC),
});

export const updateUserRoleSchema = z.object({
  targetId: z.string().min(1),
  role: z.nativeEnum(Role),
});

export const stockItemSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(200),
    category: z.string().trim().min(1).max(100).default("General"),
    kind: z.nativeEnum(StockKind).default(StockKind.PART),
    quality: z.nativeEnum(StockQuality).default(StockQuality.NEW),
    unit: z.string().trim().min(1).max(20).default("pcs"),
    quantity: requiredNumber(z.coerce.number().min(0, "Quantity cannot be negative")),
    minStock: requiredNumber(z.coerce.number().min(0)).default(0),
    price: requiredNumber(z.coerce.number().min(0, "Price cannot be negative")),
    description: z.string().trim().max(1000).default(""),
  })
  .superRefine((data, ctx) => {
    if (data.kind === StockKind.PART && !Number.isInteger(data.quantity)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["quantity"],
        message: "Spare-part quantities must be whole numbers.",
      });
    }
  });

export const stockAdjustSchema = z.object({
  stockItemId: z.string().min(1),
  delta: requiredNumber(z.coerce.number()).refine((v) => v !== 0, "Adjustment cannot be zero"),
  note: z.string().trim().max(500).default(""),
});

export const stockDeleteSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, "No items selected.").max(100),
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

export const updateServiceRecordDetailsSchema = z.object({
  ownerName: z.string().trim().min(1, "Owner name is required").max(200),
  ownerAddress: z.string().trim().max(500).default(""),
  ownerContact: z.string().trim().max(100).default(""),
  brand: z.string().trim().max(100).default(""),
  type: z.string().trim().max(100).default(""),
  color: z.string().trim().max(50).default(""),
});

export const bulkStatusSchema = z.object({

  ids: z.array(z.string().min(1)).min(1, "Select at least one record.").max(100),
  status: z.nativeEnum(ServiceStatus),
});

export const timelineEntrySchema = z
  .object({
    serviceRecordId: z.string().min(1),
    type: z.nativeEnum(TimelineEntryType),
    description: z.string().trim().min(1, "Description is required").max(500),
    minutes: requiredNumber(z.coerce.number().int().min(0)).optional(),
    stockItemId: z.string().optional().nullable(),
    quantity: requiredNumber(z.coerce.number().min(0)).default(1),
    unitPrice: requiredNumber(z.coerce.number().min(0)).default(0),
  })
  .superRefine((data, ctx) => {
    if (data.type === TimelineEntryType.PART && !data.stockItemId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["stockItemId"],
        message: "Select a stock item for part entries.",
      });
    }
    if (data.type === TimelineEntryType.PART && (!Number.isInteger(data.quantity) || data.quantity < 1)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["quantity"],
        message: "Part quantity must be a whole number of at least 1.",
      });
    }
    if (data.type === TimelineEntryType.CONSUMABLE && !data.stockItemId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["stockItemId"],
        message: "Select a consumable for consumable entries.",
      });
    }
    if (data.type === TimelineEntryType.CONSUMABLE && data.quantity <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["quantity"],
        message: "Consumable quantity must be greater than 0.",
      });
    }
    if (data.type === TimelineEntryType.OIL && !data.stockItemId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["stockItemId"],
        message: "Select an oil for oil entries.",
      });
    }
    if (data.type === TimelineEntryType.OIL && data.quantity <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["quantity"],
        message: "Oil quantity must be greater than 0.",
      });
    }
    if (data.type === TimelineEntryType.LABOR && (!data.minutes || data.minutes < 1)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["minutes"],
        message: "Labor entries need at least 1 minute.",
      });
    }
    if (data.type !== TimelineEntryType.OTHER && !(data.unitPrice > 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["unitPrice"],
        message: "Only 'Other' entries may have a 0 price.",
      });
    }
  });

export const standardPriceSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  price: requiredNumber(z.coerce.number().min(0, "Price cannot be negative")),
  description: z.string().trim().max(1000).default(""),
  active: z.boolean().default(true),
});

export const invoiceItemInputSchema = z
  .object({
    type: z.nativeEnum(InvoiceItemType).default(InvoiceItemType.SERVICE),
    description: z.string().trim().min(1, "Item description is required").max(500),
    quantity: requiredNumber(z.coerce.number().min(0, "Quantity cannot be negative")),
    unitPrice: requiredNumber(z.coerce.number().min(0, "Unit price cannot be negative")),
    stockItemId: z.string().optional().nullable(),
    preDeducted: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.type === InvoiceItemType.CONSUMABLE) {
      if (data.quantity <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["quantity"],
          message: "Consumable quantity must be greater than 0.",
        });
      }
    } else if (!Number.isInteger(data.quantity) || data.quantity < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["quantity"],
        message: "Quantity must be a whole number of at least 1.",
      });
    }
  });

export const saveInvoiceSchema = z.object({
  id: z.string().optional(),
  serviceRecordId: z.string().optional().nullable(),
  date: dateString,
  customerName: z.string().trim().min(1, "Customer name is required").max(200),
  customerAddress: z.string().trim().max(500).default(""),
  customerContact: z.string().trim().max(100).default(""),
  vehiclePlate: z.string().trim().max(40).default(""),
  vehicleBrand: z.string().trim().max(100).default(""),
  vehicleType: z.string().trim().max(100).default(""),
  vehicleColor: z.string().trim().max(50).default(""),
  notes: z.string().trim().max(2000).default(""),
  discount: requiredNumber(z.coerce.number().min(0)).default(0),
  tax: requiredNumber(z.coerce.number().min(0)).default(0),
  items: z
    .array(invoiceItemInputSchema)
    .min(1, "At least one line item is required")
    .max(200, "Too many line items"),
});

export const expenseSchema = z.object({
  date: dateString,
  category: z.string().trim().min(1).max(100).default("General"),
  description: z.string().trim().min(1, "Description is required").max(500),
  amount: requiredNumber(z.coerce.number().positive("Amount must be greater than zero")),
});

export const shopSettingsSchema = z.object({
  name: z.string().trim().min(1, "Shop name is required").max(200),
  street: z.string().trim().max(300).default(""),
  city: z.string().trim().max(100).default(""),
  phone: z.string().trim().max(100).default(""),
  timezone: z.string().trim().min(1).max(100).default("Asia/Jakarta"),
  currency: z.string().trim().min(3).max(10).default("IDR"),
  laborCostPerMin: requiredNumber(z.coerce.number().min(0)).default(0),
  itemMarkupPct: requiredNumber(z.coerce.number().min(0).max(999.99)).default(20),
  invoicePrefix: z.string().trim().min(1).max(10).default("INV"),
  lotCapacity: requiredNumber(z.coerce.number().int().min(0).max(100000)).default(10),
});
