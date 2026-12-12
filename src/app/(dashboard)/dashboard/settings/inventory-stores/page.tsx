"use client";
import { SettingsListPage } from "@/components/settings/settings-list-page";
import { InventorySetupTabs } from "@/components/settings/inventory-setup-tabs";

export default function InventoryStoresPage() {
  return (
    <>
      <InventorySetupTabs />
      <SettingsListPage title="Inventory Stores" entity="inventory-stores" />
    </>
  );
}
