import type { Metadata } from "next";
import { Join } from "../../../components/Join";

export const metadata: Metadata = { title: "You’re invited to Hangout Sesh", description: "Join your friends and find a time that works.", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  return <Join code={encodeURIComponent(decodeURIComponent((await params).code))} />;
}
