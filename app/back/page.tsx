import type { Metadata } from "next";
import { Back } from "../../components/Join";

export const metadata: Metadata = { title: "Welcome back to Hangout Sesh", robots: { index: false } };

export default function Page() {
  return <Back />;
}
