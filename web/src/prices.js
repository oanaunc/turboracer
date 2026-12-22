// Every number of the coin economy lives here. The amounts are proposals, meant to be tuned after real players have raced.
// Tracks open one after another in this order; the first is free. It alternates regions so each new track looks different.
export const ORDER = [0, 1, 2, 3, 4, 8, 12, 16, 5, 9, 13, 17, 6, 10, 14, 18, 7, 11, 15, 19]
export const TRACK_COINS = [0, 1600, 1600, 1600, 1600, 2400, 2400, 2400, 2400, 2400, 3200, 3200, 3200, 3200, 3200, 4000, 4000, 4000, 4000, 4000]
export const START = 0, FINISH = 150, STAR = 180, CHIP = 35, TAKEDOWN = 40, SKILL_MAX = 400, SKILL_PER = 15, DAILY = 350, TUNE_MIN = 2000, TUNE_PARTS = [.1, .2, .3, .4], TUNE_SPEED = 2, OPENING = 300
// Time attack target for two laps in the starter car, in seconds; faster cars get a tighter one.
export const PAR = [105.4,166.6,182.7,166,137,151.2,169.1,155.4,177.2,151.5,177.6,153.5,151.3,170.4,204,168.2,151.7,172.8,210.2,191.4]
export const DRIFT_STARS = [1200, 3000, 6000]
