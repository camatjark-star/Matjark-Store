export const dynamic = "force-static";

export function GET() {
  return Response.json({}, {
    headers: {
      "Cache-Control": "public, max-age=86400",
    },
  });
}
