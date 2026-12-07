import { NextResponse } from "next/server";
import { checkRateLimit, recordSystemError } from "@/lib/system-errors";
import { z } from "zod";

const schema = z.object({
  message: z.string().max(2000).optional(),
  digest: z.string().max(200).optional(),
  route: z.string().max(500).optional(),
});

export async function POST(request: Request) {
  const key = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!(await checkRateLimit(`system-error:${key}`, 30, 60))) return NextResponse.json({ ok: false }, { status: 429 });
  const body = schema.safeParse(await request.json().catch(() => ({})));
  if (!body.success) return NextResponse.json({ ok: false }, { status: 400 });
  await recordSystemError({ message: body.data.message ?? "Client error", route: body.data.route, digest: body.data.digest });
  return NextResponse.json({ ok: true });
}
