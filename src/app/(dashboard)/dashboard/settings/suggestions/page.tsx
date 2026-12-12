"use client";
import { SettingsListPage } from "@/components/settings/settings-list-page";

export default function SuggestionsPage() {
  return (
    <SettingsListPage
      title="Advice"
      entity="suggestions"
      hasType
      typeOptions={["oral_hygiene", "dietary", "lifestyle", "post_operative", "follow_up"]}
    />
  );
}
