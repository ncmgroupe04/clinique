import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();
  let database: "ok" | "error" = "ok";
  try {
    const supabase = createServiceClient();
    const { error } = await supabase.from("structures").select("id", { head: true }).limit(1);
    if (error) database = "error";
  } catch {
    database = "error";
  }
  return NextResponse.json({
    status: database === "ok" ? "ok" : "degraded",
    database,
    checks: { app: "ok", database },
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
  }, { status: database === "ok" ? 200 : 503 });
}
