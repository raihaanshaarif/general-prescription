import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { clinicalNote, mentionQuote } from "@/lib/drug-interactions-server";

/** GET ?of=ibuprofen&about=warfarin: the sentences of one medicine's interaction text that name the other. */
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const of = (req.nextUrl.searchParams.get("of") ?? "").toLowerCase().slice(0, 80);
  // ?of=paracetamol&note=child (or pregnancy): that medicine's own text from the medicine database
  const note = req.nextUrl.searchParams.get("note");
  if (of && (note === "child" || note === "pregnancy")) return NextResponse.json((await clinicalNote(of, note)) ?? { generic: "", text: "" });
  const about = (req.nextUrl.searchParams.get("about") ?? "").toLowerCase().slice(0, 80);
  if (!of || !about) return NextResponse.json({ error: "of and about are needed" }, { status: 400 });
  return NextResponse.json((await mentionQuote(of, about)) ?? { generic: "", sentences: [] });
}
