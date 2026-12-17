export type Drug = {
  id: string;
  name: string;
  category: string;
  unit: string;
  cost_price: number;
  selling_price: number;
  stock_qty: number;
  reorder_level: number;
  expiry_date: string | null;
  created_at: string;
};

export type ProcurementOrder = {
  id: string;
  supplier: string;
  status: 'pending' | 'received' | 'cancelled';
  order_date: string;
  received_date: string | null;
  created_at: string;
};

export type ProcurementItem = {
  id: string;
  order_id: string;
  drug_id: string | null;
  drug_name: string;
  quantity: number;
  unit_cost: number;
};

export type StockMovement = {
  id: string;
  drug_id: string | null;
  drug_name: string;
  movement_type: 'receive' | 'dispense' | 'adjustment';
  quantity: number;
  reason: string | null;
  created_at: string;
};

export type Invoice = {
  id: string;
  invoice_number: string;
  patient_name: string;
  status: 'unpaid' | 'partial' | 'paid';
  subtotal: number;
  amount_paid: number;
  created_at: string;
};

export type InvoiceItem = {
  id: string;
  invoice_id: string;
  drug_id: string | null;
  drug_name: string;
  quantity: number;
  unit_price: number;
};

export type Payment = {
  id: string;
  invoice_id: string;
  amount: number;
  method: 'cash' | 'transfer' | 'pos';
  reference: string | null;
  channel?: 'counter' | 'online';
  status?: 'pending' | 'successful' | 'failed';
  created_at: string;
};

export type OrderWithItems = ProcurementOrder & { items: ProcurementItem[] };
export type InvoiceWithItems = Invoice & { items: InvoiceItem[] };
