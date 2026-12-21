import { redirect } from "next/navigation";

/** Friendly doc links such as /docs/methodology open the reader at the matching page. */
export default async function DocRedirect({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(`/docs?doc=${encodeURIComponent(slug)}`);
}
