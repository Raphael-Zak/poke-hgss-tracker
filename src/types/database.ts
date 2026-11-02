export type CardCategory = 'PRIME' | 'LEGENDE';
export type LegendHalf = 'HAUT' | 'BAS' | null;
export type CardCondition = 'Bon état' | 'Très bon état' | 'Excellent' | 'Near Mint' | 'Mint';
export type SaleType = 'SINGLE' | 'LOT_WEIGHTED' | 'MANUAL_INIT';

export interface Card {
  id: string;
  name: string;
  category: CardCategory;
  legend_half: LegendHalf;
  legend_pair_id: string | null;
  set_name: string;
  set_code: string;
  card_number: string;
  image_url: string;
  initial_price: number;
  current_market_price: number;
  ebay_search_query: string;
  sort_order: number;
  created_at?: string;
}

export interface CollectionItem {
  card_id: string;
  is_owned: boolean;
  purchase_price: number | null;
  purchase_date: string | null;
  condition: CardCondition | null;
  source_notes: string | null;
  updated_at?: string;
}

export interface PriceHistoryItem {
  id: string;
  card_id: string;
  price: number;
  sale_date: string;
  sale_type: SaleType;
  platform: string;
  condition_detected: string | null;
  source_title: string | null;
  source_url: string | null;
  lot_total_price: number | null;
  created_at?: string;
}

export interface PendingScrapedSale {
  id: string;
  ebay_item_id: string;
  title: string;
  total_price: number;
  sale_date: string;
  condition_label: string | null;
  item_url: string;
  image_url: string | null;
  is_lot_suspected: boolean;
  matched_card_ids: string[];
  status: 'PENDING' | 'VALIDATED' | 'REJECTED';
  created_at?: string;
}

// Type enrichi combinant une carte, son état dans ta collection et son historique de prix
export interface CardWithCollection extends Card {
  collection?: CollectionItem | null;
  price_history?: PriceHistoryItem[];
}