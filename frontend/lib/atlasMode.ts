/**
 * Whether the private owner-preview Slice atlas layer is available.
 *
 * - The full local app (not a static build) always includes the atlas route.
 * - A static build includes it only when it was built with the explicit owner-preview
 *   switch (`--atlas-preview`, which sets NEXT_PUBLIC_ATLAS_PREVIEW=1).
 * - The default public static build has neither flag, so atlas routes, assets and
 *   links are excluded from it.
 */
export const ATLAS_PREVIEW_ENABLED =
  process.env.NEXT_PUBLIC_ATLAS_PREVIEW === "1" || process.env.NEXT_PUBLIC_EDUCATION_STATIC !== "1";
