"use client";
import { SettingsListPage } from "@/components/settings/settings-list-page";

export default function SuggestionsPage() {
  return (
    <SettingsListPage
      title="Advice"
      entity="suggestions"
      hasType
      typeOptions={["general", "danger_signs", "dietary", "lifestyle", "follow_up"]}
    />
  );
}
