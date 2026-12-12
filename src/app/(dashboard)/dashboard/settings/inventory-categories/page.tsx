"use client";
import { SettingsListPage } from "@/components/settings/settings-list-page";
import { InventorySetupTabs } from "@/components/settings/inventory-setup-tabs";

export default function InventoryCategoriesPage() {
  return (
    <>
      <InventorySetupTabs />
      <SettingsListPage title="Inventory Categories" entity="inventory-categories" />
    </>
  );
}
