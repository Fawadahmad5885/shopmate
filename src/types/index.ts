/** @deprecated Use Supabase auth User; app profile is in `profiles` */
export interface AppUserLegacy {
  id: string;
  email: string;
  shop_name?: string;
}

/** List / card view for a saved sale (backed by finance_records) */
export interface Receipt {
  id: string;
  user_id: string;
  total_amount: number;
  created_at: string;
  /** From finance_records for shopkeeper list */
  source?: string;
  cogsAmount?: number;
}

export interface ReceiptItem {
  id?: string;
  receipt_id?: string;
  item_name: string;
  quantity: number;
  price: number;
  /** When sale is from stock (inventory) */
  inventory_item_id?: string;
}

export interface ReceiptWithItems extends Receipt {
  items: ReceiptItem[];
}
