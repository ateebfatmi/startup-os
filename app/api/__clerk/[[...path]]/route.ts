import { NextResponse } from "next/server";

function disabled() {
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}

export const GET = disabled;
export const POST = disabled;
export const PUT = disabled;
export const DELETE = disabled;
export const PATCH = disabled;
