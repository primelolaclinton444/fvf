/** Total fee, as a percent of the pot. Keep in step with settle_challenge in the database. */
export const FEE_PCT = 10;

export function potFor(stake: number) {
  const pot = stake * 2;
  const fee = Math.floor((pot * FEE_PCT) / 100);
  return { pot, fee, prize: pot - fee };
}
