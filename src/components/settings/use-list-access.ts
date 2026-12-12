"use client";

import { useSession } from "next-auth/react";
import { LIST_KINDS, SCOPE_LABELS, canAddTo, canSetInvestigationPrices, type ItemScope } from "@/lib/shared-lists";

/**
 * What the signed-in user may do with a list, so editors only show controls that will work.
 * The list API enforces the same rules.
 */
export function useListAccess(entity: string) {
  const { data } = useSession();
  const userType = (data?.user as { userType?: string } | undefined)?.userType;
  const kind = LIST_KINDS[entity];
  return {
    canAdd: canAddTo(entity, userType),
    /** The super admin, keeping the shared lists */
    manageShared: userType === "superadmin",
    canSetPrices: canSetInvestigationPrices(userType),
    /** A shared list the user can only read: explain who keeps it */
    readOnlyNote:
      kind === "shared" && userType !== "superadmin"
        ? "This list is shared by every clinic and kept by the super admin. Contact them to add or change an item."
        : null,
  };
}

/** A small label for items that aren't from the shared list, e.g. "Your clinic". */
export function scopeLabel(scope: ItemScope | undefined): string | null {
  return scope && scope !== "shared" ? SCOPE_LABELS[scope] : null;
}
