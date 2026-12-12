import { PagedBody } from "@/components/pagination";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getActiveChamberId } from "@/lib/active-chamber";
import Link from "next/link";
import { formatCurrency } from "@/lib/utils";
import { Plus, AlertTriangle, Package, DollarSign, TrendingDown } from "lucide-react";

export default async function StockListPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const chamberId = await getActiveChamberId();

  const items = await prisma.inventoryItem.findMany({
    where: chamberId ? { chamberId } : {},
    include: { category: true, supplier: true },
    orderBy: { name: "asc" },
  });

  const lowStock = items.filter((i) => i.quantity <= 5);
  const totalValue = items.reduce((sum, i) => sum + (i.price || 0) * i.quantity, 0);
  const totalItems = items.length;

  return (
    <div className="space-y-6">
      {/* ─── Header ─── */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="page-title">
            Inventory Stock
          </h1>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1">
            {totalItems} items in stock • {formatCurrency(totalValue)} total value
          </p>
        </div>
        <Link href="/dashboard/inventory/add" className="btn-primary text-xs h-9">
          <Plus size={14} />
          Add Stock
        </Link>
      </div>

      {/* ─── Summary Bento Grid ─── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="bento-card-premium p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800/40 flex items-center justify-center">
              <Package size={18} className="text-slate-500 dark:text-slate-400" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Items</p>
              <p className="text-xl font-semibold text-slate-900 dark:text-slate-100">{totalItems}</p>
            </div>
          </div>
        </div>
        <div className="bento-card-premium p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 flex items-center justify-center">
              <DollarSign size={18} className="text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Stock Value</p>
              <p className="text-xl font-semibold text-emerald-600 dark:text-emerald-400">{formatCurrency(totalValue)}</p>
            </div>
          </div>
        </div>
        <div className="bento-card-premium p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-red-50 dark:bg-red-950/30 flex items-center justify-center">
              <TrendingDown size={18} className="text-red-600 dark:text-red-400" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Low Stock</p>
              <p className="text-xl font-semibold text-red-600 dark:text-red-400">{lowStock.length}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Low stock alert */}
      {lowStock.length > 0 && (
        <div className="bg-red-50 dark:bg-red-950 border border-red-200 dark:border-slate-800 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle size={16} className="text-red-500 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-sm font-medium text-red-800 dark:text-red-200 mb-1">Low Stock Alert</p>
            <div className="flex flex-wrap gap-1.5">
              {lowStock.map((item) => (
                <span key={item.id} className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-red-100 dark:bg-[#2B0A0A] text-red-700 dark:text-red-200">
                  {item.name} ({item.quantity} {item.unit || "pcs"})
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bento-card-premium overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Category</th>
                <th>Supplier</th>
                <th>Quantity</th>
                <th>Unit Price</th>
                <th>Total Value</th>
              </tr>
            </thead>
            <PagedBody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-slate-300 dark:text-slate-400">
                    No stock items. Add your first item.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <p className="font-medium text-slate-700 dark:text-slate-200">{item.name}</p>
                      {item.description && (
                        <p className="text-[11px] text-slate-400 dark:text-slate-400">{item.description}</p>
                      )}
                    </td>
                    <td>{item.category?.name || "—"}</td>
                    <td>{item.supplier?.name || "—"}</td>
                    <td>
                      <span className={`font-semibold ${item.quantity <= 5 ? "text-red-600 dark:text-red-300" : "text-slate-700 dark:text-slate-200"}`}>
                        {item.quantity}
                      </span>
                      {item.unit && <span className="text-slate-400 dark:text-slate-400 ml-1 text-xs">{item.unit}</span>}
                    </td>
                    <td>{formatCurrency(item.price || 0)}</td>
                    <td className="font-medium text-slate-700 dark:text-slate-200">
                      {formatCurrency((item.price || 0) * item.quantity)}
                    </td>
                  </tr>
                ))
              )}
            </PagedBody>
          </table>
        </div>
      </div>
    </div>
  );
}
