// Hand-maintained mirror of the backend API shapes (backend/src/**/**.schema.ts
// is the source of truth). All *Paise fields arrive as JSON numbers.

export type Role = "OWNER" | "ADMIN" | "BILLER" | "VIEWER";

export interface Me {
  id: string;
  name: string;
  email: string;
  memberships: {
    role: Role;
    company: {
      id: string;
      legalName: string;
      tradeName: string | null;
      stateCode: string;
      gstin: string | null;
    };
  }[];
}

export interface Company {
  id: string;
  legalName: string;
  tradeName: string | null;
  gstin: string | null;
  stateCode: string;
  addressLine: string | null;
  city: string | null;
  pincode: string | null;
  phone: string | null;
  invoicePrefix: string;
  myRole?: Role;
}

export interface Party {
  id: string;
  name: string;
  type: "CUSTOMER" | "SUPPLIER" | "BOTH";
  gstin: string | null;
  stateCode: string;
  billingAddress: string | null;
  phone: string | null;
  email: string | null;
  creditDays: number;
  openingBalancePaise: number;
  balanceType: "RECEIVABLE" | "PAYABLE";
  isActive: boolean;
  balancePaise?: number;
}

export interface LedgerEntry {
  kind: "INVOICE" | "PAYMENT";
  id: string;
  date: string;
  label: string;
  status: string;
  deltaPaise: number;
  runningBalancePaise: number;
}

export interface Item {
  id: string;
  name: string;
  designNumber: string | null;
  barcode: string | null;
  imageUrl: string | null;
  imagePublicId: string | null;
  type: "GOODS" | "SERVICE";
  hsnOrSac: string;
  unit: string;
  secondaryUnit: string | null;
  conversionFactor: string | null;
  salePricePaise: number;
  purchasePricePaise: number;
  taxRatePercent: string; // Prisma Decimal serializes as string
  lowStockThreshold: string;
  isActive: boolean;
  stockQty?: number;
}

export type InvoiceStatus = "ISSUED" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";

export interface InvoiceImage {
  id: string;
  url: string;
  publicId: string;
}

export interface InvoiceLine {
  id: string;
  itemId: string;
  description: string;
  hsnOrSac: string;
  quantity: string;
  unit: string;
  ratePaise: number;
  discountPercent: string;
  taxableValuePaise: number;
  taxRatePercent: string;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  lineTotalPaise: number;
}

export interface Invoice {
  id: string;
  type: "SALE" | "PURCHASE";
  invoiceNumber: string;
  financialYear: string;
  partyId: string;
  party?: Party | { id: string; name: string };
  company?: Company;
  invoiceDate: string;
  dueDate: string | null;
  placeOfSupplyStateCode: string;
  supplyType: "INTRA" | "INTER";
  status: InvoiceStatus;
  subtotalPaise: number;
  totalCgstPaise: number;
  totalSgstPaise: number;
  totalIgstPaise: number;
  roundOffPaise: number;
  grandTotalPaise: number;
  amountPaidPaise: number;
  notes: string | null;
  lines?: InvoiceLine[];
  images?: InvoiceImage[];
  allocations?: {
    id: string;
    amountPaise: number;
    payment: { id: string; date: string; mode: string; reference: string | null; status: string };
  }[];
  createdAt?: string;
}

export interface Payment {
  id: string;
  direction: "IN" | "OUT";
  partyId: string;
  party?: { id: string; name: string };
  amountPaise: number;
  mode: "CASH" | "UPI" | "BANK" | "CHEQUE" | "CARD";
  date: string;
  reference: string | null;
  notes: string | null;
  status: "ACTIVE" | "CANCELLED";
  allocations?: { id: string; amountPaise: number; invoice: { id?: string; invoiceNumber: string } }[];
}

export interface ActivityEntry {
  id: string;
  action: "CREATE" | "UPDATE" | "CANCEL";
  entity: string;
  entityId: string;
  summary: string;
  before: unknown;
  after: unknown;
  createdAt: string;
  actor: { id: string; name: string; email: string };
}

export interface DashboardData {
  todaySalesPaise: number;
  todaySalesCount: number;
  monthSalesPaise: number;
  monthSalesCount: number;
  monthPurchasesPaise: number;
  monthPurchasesCount: number;
  totalReceivablePaise: number;
  totalPayablePaise: number;
  overdueTotalPaise: number;
  overdueInvoices: Invoice[];
  lowStock: {
    id: string;
    name: string;
    designNumber: string | null;
    unit: string;
    stockQty: number;
    lowStockThreshold: number;
  }[];
  recentActivity: ActivityEntry[];
}

export interface GstPreview {
  supplyType: "INTRA" | "INTER";
  subtotalPaise: number;
  totalCgstPaise: number;
  totalSgstPaise: number;
  totalIgstPaise: number;
  roundOffPaise: number;
  grandTotalPaise: number;
  lines: {
    taxableValuePaise: number;
    cgstPaise: number;
    sgstPaise: number;
    igstPaise: number;
    lineTotalPaise: number;
  }[];
}
