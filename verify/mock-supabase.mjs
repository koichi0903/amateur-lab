import http from "node:http";

const work = {
  id: 471273,
  product_id: "verify471273",
  title: "ローカル検証用：セール終了カウントダウン表示",
  actress: "検証モデル",
  genre: "検証",
  maker: "検証メーカー",
  series: null,
  score: 70,
  actress_score: 0,
  genre_score: 0,
  maker_score: 0,
  series_score: 0,
  actress_point: 0,
  genre_point: 0,
  maker_point: 0,
  series_point: 0,
  review_score: 0,
  review_count_score: 0,
  discount_score: 0,
  ranking_score: 0,
  new_release_score: 0,
  long_hit_point: 0,
  ranking: 0,
  price: 1980,
  sale_price: 396,
  list_price: 1980,
  discount_rate: 80,
  review_count: 0,
  review_average: 0,
  release_date: "2026-12-01",
  image_url: "/file.svg",
  sample_movie_url: null,
  affiliate_url: "https://example.invalid/verify471273",
  url: null,
  memo: null,
  stage: "REGULAR",
  is_on_sale: true,
  playwright_status: "",
  label: null,
  sale_end_at: "2026-12-23T00:00:00Z",
  product_release_date: "2026-12-01",
  duration: null,
  is_bottom_price: false,
  is_lowest_price: false,
  lowest_price: 396,
  previous_realtime_rank: null,
  realtime_rank: null,
};

const server = http.createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://127.0.0.1:54321");
  const table = url.pathname.split("/").at(-1);
  let payload = [];

  if (table === "works") payload = [work];
  else if (table === "get_work_related_candidates") payload = [];

  const expectsObject = request.headers.accept?.includes("vnd.pgrst.object+json");
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify(expectsObject && table === "works" ? work : payload));
});

server.listen(54321, "127.0.0.1", () => {
  console.log("Mock Supabase listening on 127.0.0.1:54321");
});
