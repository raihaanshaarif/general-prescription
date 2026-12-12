"use client";
import { SettingsListPage } from "@/components/settings/settings-list-page";
import { InventorySetupTabs } from "@/components/settings/inventory-setup-tabs";

export default function InventorySuppliersPage() {
  return (
    <>
      <InventorySetupTabs />
      <SettingsListPage title="Inventory Suppliers" entity="inventory-suppliers" />
    </>
  );
}
