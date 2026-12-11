import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getAirline, getAssetPath } from "soaring-symbols";

const SAFE_QUERY = /^[A-Za-z0-9 *._-]{1,64}$/;
const SAFE_RELATIVE_SVG = /^[a-z0-9-/]+\.svg$/;

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const { searchParams } = new URL(request.url);
  const fallbackName = searchParams.get("name")?.trim() || "";
  let decodedCode = "";
  try {
    decodedCode = decodeURIComponent(code).trim();
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  const queries = [decodedCode, fallbackName].filter(
    (q) => q.length > 0 && SAFE_QUERY.test(q)
  );

  let airline = undefined;
  for (const query of queries) {
    airline = getAirline(query);
    if (airline) break;
  }

  if (!airline) {
    return new NextResponse(null, { status: 404 });
  }

  const assetPkgPath =
    getAssetPath(airline, "icon") ?? getAssetPath(airline, "logo");
  if (!assetPkgPath) {
    return new NextResponse(null, { status: 404 });
  }

  const relativeFromDist = assetPkgPath.replace(/^soaring-symbols\/assets\//, "");
  if (!SAFE_RELATIVE_SVG.test(relativeFromDist) || relativeFromDist.includes("..")) {
    return new NextResponse(null, { status: 400 });
  }

  const filePath = path.join(
    process.cwd(),
    "node_modules",
    "soaring-symbols",
    "dist",
    "assets",
    relativeFromDist
  );

  try {
    const svgBuffer = await fs.readFile(/*turbopackIgnore: true*/ filePath);
    return new NextResponse(svgBuffer, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
