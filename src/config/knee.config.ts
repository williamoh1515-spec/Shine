// Knee check: pain scores (0–10) during sessions and the next morning → one signal for all training.
//
// Sources and how sure we are:
// - The approach is the pain-monitoring model used in physiotherapy (Silbernagel et al. 2007, for
//   Achilles tendons): some pain during training is fine if it has settled by the next morning and
//   doesn't build up from week to week. It is widely applied to kneecap pain, with less evidence.
// - The exact limits are clinical conventions, not hard science. The original model accepts up to
//   5/10; "green" stops at 3 here because cartilage pain is usually handled more strictly.
// - "Worse than usual" = 2 points: about the smallest change people notice on a 0–10 pain scale
//   (Farrar et al. 2001). It also keeps a 0 → 1 morning from raising a flag.
export const kneeConfig = {
  /** Pain during a session up to this is fine (green). */
  greenMax: 3,
  /** Up to this: hold (amber). Above it: step back (red). */
  amberMax: 5,
  /** A morning this many points above your usual counts as worse. */
  worseBy: 2,
  /** Your usual morning = median of the scores of this many days before. */
  usualDays: 28,
  /** With fewer earlier mornings than this, the lowest one is used (0 without any): careful at first. */
  usualMinScores: 3,
  /** Pain during sessions rising this many times in a row is a step back, even if each score is low. */
  risingSessions: 3,
  /** After a run this long the second morning is asked too: the reaction can come late. Own choice. */
  secondMorningRunM: 10000,
  /** Weeks shown in the trend charts. */
  trendWeeks: 12,
} as const

export type KneeConfig = typeof kneeConfig
