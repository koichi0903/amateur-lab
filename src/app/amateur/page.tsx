import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { pageMetadata } from "@/lib/seo";

export const revalidate = false;

export const metadata: Metadata = pageMetadata({
  title: "FANZA素人作品｜人気・セール・新着 | 発掘LAB",
  description: "FANZA公式APIで取得した素人作品を、レビュー・キャンペーン・新着から探せます。",
  canonical: "/amateur",
});

export default async function AmateurPage() {
  redirect("/");
}
