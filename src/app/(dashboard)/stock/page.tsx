import { listStockItems } from "@/services/stock.service";
import { StockManager } from "@/components/stock-manager";

export default async function StockPage() {
  const items = await listStockItems();
  const rows = items.map((i) => ({
    id: i.id,
    name: i.name,
    category: i.category,
    quantity: i.quantity,
    price: Number(i.price),
    description: i.description,
  }));

  return (
    <div>
      <h1>Stock Inventory</h1>
      <StockManager initialItems={rows} />
    </div>
  );
}
