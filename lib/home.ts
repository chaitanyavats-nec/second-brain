/** Sections on Home that can be hidden from the sidebar. Key, label. */
export const HOME_SECTIONS = [
  ['top', "Today's top 3"],
  ['mood', 'Mood check-in'],
  ['habits', 'Habits today'],
  ['agenda', 'Coming up today'],
  ['gifts', 'Gifts to order'],
  ['people', 'People to reach out to'],
  ['trip', 'Next trip'],
  ['waiting', 'Waiting on'],
] as const

export type HomeSection = (typeof HOME_SECTIONS)[number][0]
