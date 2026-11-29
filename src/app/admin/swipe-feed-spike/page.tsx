import type { Metadata } from "next";
import SwipeFeed from "./SwipeFeed";
import snapshot from "./works.json";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "管理者限定 スワイプフィード技術試作",
  robots: { index: false, follow: false, nocache: true },
};

type SwipeWork = {
  id: number;
  title: string;
  actress: string;
  image_url: string;
  sample_movie_url: string;
  price: number;
  sale_price: number | null;
  list_price: number | null;
  discount_rate: number | null;
  lowest_price: number | null;
  is_lowest_price: boolean;
  sale_end_at: string | null;
  affiliate_url: string;
};

export default function AdminSwipeFeedSpikePage() {
  return <SwipeFeed works={snapshot as SwipeWork[]} />;
}
