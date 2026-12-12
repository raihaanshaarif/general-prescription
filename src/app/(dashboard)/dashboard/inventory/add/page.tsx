"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Package, Save } from "lucide-react";

export default function AddStockPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    fetch("/api/settings/inventory-categories").then((r) => r.json()).then(setCategories);
    fetch("/api/settings/inventory-suppliers").then((r) => r.json()).then(setSuppliers);
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    const formData = new FormData(e.currentTarget);
    const data = {
      name: formData.get("name"),
      categoryId: formData.get("categoryId") || null,
      supplierId: formData.get("supplierId") || null,
      quantity: formData.get("quantity"),
      unit: formData.get("unit"),
      price: formData.get("price"),
      description: formData.get("description"),
    };

    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to add stock");
      }

      setSuccess("Stock added successfully!");
      (e.target as HTMLFormElement).reset();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-primary-600 rounded-lg flex items-center justify-center">
          <Package size={20} className="text-white" />
        </div>
        <div>
          <h1 className="page-title">Add Stock</h1>
          <p className="text-sm text-slate-400 dark:text-slate-400">Add new items to current chamber inventory</p>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-950 border border-red-200 dark:border-slate-800 text-red-700 dark:text-red-300 px-4 py-3 rounded-lg text-sm">{error}</div>
      )}
      {success && (
        <div className="bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-slate-800 text-emerald-700 dark:text-emerald-300 px-4 py-3 rounded-lg text-sm">{success}</div>
      )}

      <form onSubmit={handleSubmit} className="card space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="form-label">Item Name <span className="text-red-500">*</span></label>
            <input name="name" type="text" className="form-input" placeholder="e.g. Dental Composite, Gloves" required />
          </div>
          <div>
            <label className="form-label">Category</label>
            <select name="categoryId" className="form-input">
              <option value="">No category</option>
              {categories.map((c: any) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="form-label">Supplier</label>
            <select name="supplierId" className="form-input">
              <option value="">No supplier</option>
              {suppliers.map((s: any) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="form-label">Quantity <span className="text-red-500">*</span></label>
            <input name="quantity" type="number" min="1" className="form-input" placeholder="0" required />
          </div>
          <div>
            <label className="form-label">Unit</label>
            <input name="unit" type="text" className="form-input" placeholder="pcs, box, pack, ml" />
          </div>
          <div>
            <label className="form-label">Unit Price</label>
            <input name="price" type="number" step="0.01" min="0" className="form-input" placeholder="0.00" />
          </div>
          <div>
            <label className="form-label">Description</label>
            <input name="description" type="text" className="form-input" placeholder="Optional notes" />
          </div>
        </div>

        <div className="flex gap-3 pt-2">
          <button type="submit" disabled={loading} className="btn-primary">
            <Save size={15} />
            {loading ? "Adding..." : "Add to Stock"}
          </button>
          <button type="button" onClick={() => router.push("/dashboard/inventory/stock")} className="btn-secondary">
            View Stock List
          </button>
        </div>
      </form>
    </div>
  );
}
