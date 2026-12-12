import { prisma } from "@/lib/db";

/** What the printed prescription needs for its header and footer. */
export interface PrintLayout {
  printHeaderLeft: string;
  printHeaderRight: string;
  printFooter: string;
  /** Pre-printed pad: leave blank space instead of printing the header. */
  printHeaderDisabled: boolean;
  printHeaderHeight: number;
}

export const DEFAULT_HEADER_HEIGHT = 120;

type LayoutSource = {
  printHeaderLeft?: string | null;
  printHeaderRight?: string | null;
  printFooter?: string | null;
  printHeaderDisabled?: boolean | null;
  printHeaderHeight?: number | null;
} | null | undefined;

/** The chamber's general layout, falling back to the clinic-wide settings for empty parts. */
export function chamberPrintLayout(chamber: LayoutSource, settings: LayoutSource): PrintLayout {
  return {
    printHeaderLeft: chamber?.printHeaderLeft || settings?.printHeaderLeft || "",
    printHeaderRight: chamber?.printHeaderRight || settings?.printHeaderRight || "",
    printFooter: chamber?.printFooter || settings?.printFooter || "",
    printHeaderDisabled: chamber?.printHeaderDisabled || false,
    printHeaderHeight: chamber?.printHeaderHeight || DEFAULT_HEADER_HEIGHT,
  };
}

/**
 * The layout a prescription prints with. It follows the appointment, not the
 * person printing: the appointment's doctor's own layout for the appointment's
 * chamber when they have saved one, otherwise the chamber's general layout.
 */
export async function resolvePrintLayout(
  doctorId: number,
  chamber: (NonNullable<LayoutSource> & { id: number }) | null,
  settings: LayoutSource
): Promise<PrintLayout> {
  if (chamber) {
    const own = await prisma.doctorChamber.findUnique({
      where: { doctorId_chamberId: { doctorId, chamberId: chamber.id } },
    });
    if (own?.printLayoutSet) {
      return {
        printHeaderLeft: own.printHeaderLeft || "",
        printHeaderRight: own.printHeaderRight || "",
        printFooter: own.printFooter || "",
        printHeaderDisabled: own.printHeaderDisabled,
        printHeaderHeight: own.printHeaderHeight || DEFAULT_HEADER_HEIGHT,
      };
    }
  }
  return chamberPrintLayout(chamber, settings);
}
