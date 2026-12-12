import { PagedBody } from "@/components/pagination";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getActiveChamberId } from "@/lib/active-chamber";
import { formatCurrency } from "@/lib/utils";
import { parseReportFilters, type ReportSearch } from "@/lib/report-filters";
import { ReportFilterBar } from "@/components/reports/report-filter-bar";
import { ReportExport } from "@/components/reports/report-export";

export default async function InventoryReportPage(props: { searchParams: Promise<ReportSearch> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const filters = parseReportFilters(await props.searchParams, "all");
  const chamberId = filters.chamberId ?? (await getActiveChamberId());

  const items = await prisma.inventoryItem.findMany({
    where: chamberId ? { chamberId } : {},
    include: { category: true, store: true },
    orderBy: { name: "asc" },
  });

  // Group by category
  const byCategory: Record<string, { count: number; value: number; lowStock: number }> = {};
  items.forEach((item) => {
    const cat = item.category?.name || "Uncategorized";
    if (!byCategory[cat]) byCategory[cat] = { count: 0, value: 0, lowStock: 0 };
    byCategory[cat].count += item.quantity;
    byCategory[cat].value += (item.price || 0) * item.quantity;
    if (item.quantity <= 5) byCategory[cat].lowStock++;
  });

  // Group by store
  const byStore: Record<string, { count: number; items: number }> = {};
  items.forEach((item) => {
    const store = item.store?.name || "Unassigned";
    if (!byStore[store]) byStore[store] = { count: 0, items: 0 };
    byStore[store].count += item.quantity;
    byStore[store].items++;
  });

  return (
    <div className="space-y-6">
      <div className="page-header flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Inventory Report</h1>
          <p className="page-subtitle">
            {items.length} items • stock value {formatCurrency(items.reduce((s, i) => s + (i.price || 0) * i.quantity, 0))} • {items.filter((i) => i.quantity <= 5).length} low on stock
          </p>
        </div>
        <ReportExport
          filename="inventory"
          rows={items.map((i) => ({
            name: i.name,
            category: i.category?.name || "Uncategorized",
            store: i.store?.name || "Unassigned",
            quantity: i.quantity,
            price: i.price || 0,
            value: (i.price || 0) * i.quantity,
            low: i.quantity <= 5 ? "Low" : "",
          }))}
          columns={[
            { key: "name", label: "Item" },
            { key: "category", label: "Category" },
            { key: "store", label: "Store" },
            { key: "quantity", label: "Quantity" },
            { key: "price", label: "Unit price" },
            { key: "value", label: "Stock value" },
            { key: "low", label: "Low stock" },
          ]}
        />
      </div>

      <ReportFilterBar path="/dashboard/reports/inventory" filters={{ ...filters, chamberId }} showDates={false} showDoctor={false} />

      {/* By Category */}
      <div className="card">
        <h3 className="text-lg font-semibold mb-4">Stock by Category</h3>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Total Quantity</th>
                <th>Total Value</th>
                <th>Low Stock Items</th>
              </tr>
            </thead>
            <PagedBody>
              {Object.entries(byCategory).map(([cat, data]) => (
                <tr key={cat}>
                  <td className="font-medium">{cat}</td>
                  <td>{data.count}</td>
                  <td>{formatCurrency(data.value)}</td>
                  <td>
                    {data.lowStock > 0 ? (
                      <span className="text-red-600 dark:text-red-300 font-medium">
                        {data.lowStock}
                      </span>
                    ) : (
                      <span className="text-emerald-600 dark:text-emerald-300">0</span>
                    )}
                  </td>
                </tr>
              ))}
            </PagedBody>
          </table>
        </div>
      </div>

      {/* By Store */}
      <div className="card">
        <h3 className="text-lg font-semibold mb-4">Stock by Store</h3>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Store</th>
                <th>Total Items</th>
                <th>Total Quantity</th>
              </tr>
            </thead>
            <PagedBody>
              {Object.entries(byStore).map(([store, data]) => (
                <tr key={store}>
                  <td className="font-medium">{store}</td>
                  <td>{data.items}</td>
                  <td>{data.count}</td>
                </tr>
              ))}
            </PagedBody>
          </table>
        </div>
      </div>
    </div>
  );
}
