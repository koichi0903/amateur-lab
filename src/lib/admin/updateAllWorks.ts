import { updateNewWorks } from "./updateNewWorks";
import { updateSemiNewWorks } from "./updateSemiNewWorks";
import { updateOldWorks } from "./updateOldWorks";
import { updateSaleWorks } from "./updateSaleWorks";
import { updateEndedSaleWorks } from "./updateEndedSaleWorks";
import { updateRanking } from "./updateRanking";
import { updateScore } from "./updateScore";
import { updateReviewWorks } from "./updateReviewWorks";
import { updateReserveWorks } from "./updateReserveWorks";

export async function updateAllWorks() {

  try {
    await updateReserveWorks();

    await updateNewWorks();

    await updateSemiNewWorks();

    await updateOldWorks();

    await updateSaleWorks();

    await updateEndedSaleWorks();

    await updateReviewWorks();

    await updateRanking();

    await updateScore();

  } catch (error) {
    console.error("全更新失敗", error);
    throw error;
  }
}
