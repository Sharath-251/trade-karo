export const TRADING_RULES = [
  'Just follow M30 / H1 timeframe',
  'Follow current session trend',
  'Be aware of fakeouts with current session trend',
  'Keep SL below/above prev M30/M15/recent H/L (Max loss 25 pips)',
  'If entry candle wick is long, keep SL at recent low/high (capped at 25p)',
  'TP: secure 75%-90% at 25-30p, BE at +15p, max TP up to 40 pips',
  'Even if SL > 40 pips, secure min 25 pips (75%-90%)',
  'If H1 / H4 zones are nearby (< 40 pips clean range): NO TRADE',
  'All setups must be within high-volume session time',
];

export const ENTRY_CHECKLIST = [
  'Is SL reasonable and can you manage risk? (P.SL too far = NO TRADE)',
  'Wick is NOT more than 50% retrace? (>50% retrace = NO TRADE)',
  'Candle did NOT just start? (First 1-2 min = NO ENTRY)',
  'Already formed wick (min 10-15p)? Long wick = enter on flip',
  '1st break wait -> enter on re-break / own high-low break',
  'Candle did NOT close far from S/R without retrace? (Wait A+ / Pullback)',
  'Entering on wick aligns with current session volume & trend?',
  'HTF (M30/H1) trend aligns with entry? (Not 4th/5th motion candle)',
  'H1 / H4 level NOT near? Left clean range min 40p+?',
  'Got volume? M15/M30 good closures (small body no vol = WAIT)',
];

export const MANAGE_RISK_RULES = [
  'Pushed in +15p profit -> move to BE / set P.SL 50% at entry',
  'Price struggling to push -> cut 50-75%',
  'After break of prev H/L, coming back to entry -> cut 50-75% (MUST)',
  'Own low/high break -> cut 75% or full',
  'Entered on the wick -> move to BE when flipped',
  'Long wick big SL -> cut when candle retraces >50% of wick',
  'Price not pushing -> cut loss when prev LTF candle L/H breaks',
];

export const PDF_SETUPS = [
  'Wickfill in Range (Scenario A & B)',
  'Breakout A+ (Bullish/Bearish close + weak retest)',
  'Breakout Impulse (Vol Time)',
  'Breakout Small Body / Breakout BigBody',
  'Breakout Wickfill / Pullback Wickfill',
  'Fakeout at S/R (Sweep & close back inside range)',
  'Pullback S/R Formed / Pullback Impulse A+',
  'S/R Buy/Sell & S/R Impulse',
  'Counter Buy/Sell (Wait for S & R to form, break R/S)',
  'Defended Breakout & After Big 200p+ Push',
];
