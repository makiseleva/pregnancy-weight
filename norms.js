// IOM 2009 weight gain recommendations for SINGLETON pregnancy.
// Source: Institute of Medicine, "Weight Gain During Pregnancy: Reexamining
// the Guidelines" (2009), summary tables.
//
// First-trimester gain (weeks 0-13): roughly 0.5-2.0 kg total for all
// categories. We model T1 as a linear ramp from 0 to a category-agnostic
// 0.5-2.0 kg by end of week 13, then add the steady weekly rate for T2/T3.

const NORMS = {
  underweight: {
    label: "Underweight",
    bmiMax: 18.5,
    totalLow: 12.5,
    totalHigh: 18.0,
    weeklyLow: 0.44,   // kg/week in T2/T3
    weeklyHigh: 0.58,
  },
  normal: {
    label: "Normal weight",
    bmiMax: 25.0,
    totalLow: 11.5,
    totalHigh: 16.0,
    weeklyLow: 0.35,
    weeklyHigh: 0.50,
  },
  overweight: {
    label: "Overweight",
    bmiMax: 30.0,
    totalLow: 7.0,
    totalHigh: 11.5,
    weeklyLow: 0.23,
    weeklyHigh: 0.33,
  },
  obese: {
    label: "Obese",
    bmiMax: Infinity,
    totalLow: 5.0,
    totalHigh: 9.0,
    weeklyLow: 0.17,
    weeklyHigh: 0.27,
  },
};

const T1_GAIN_LOW = 0.5;   // kg by end of week 13
const T1_GAIN_HIGH = 2.0;
const T1_END_WEEK = 13;

function bmi(weightKg, heightCm) {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

function categoryFor(weightKg, heightCm) {
  const b = bmi(weightKg, heightCm);
  if (b < NORMS.underweight.bmiMax) return "underweight";
  if (b < NORMS.normal.bmiMax) return "normal";
  if (b < NORMS.overweight.bmiMax) return "overweight";
  return "obese";
}

// Returns {low, high} expected total gain (kg) at the given pregnancy week.
// week is a fractional number of weeks since LMP (e.g. 15.4 = 15w 3d).
function expectedGain(week, categoryKey) {
  const cat = NORMS[categoryKey];
  if (!cat) return { low: 0, high: 0 };

  if (week <= 0) return { low: 0, high: 0 };

  if (week <= T1_END_WEEK) {
    const ratio = week / T1_END_WEEK;
    return {
      low: ratio * T1_GAIN_LOW,
      high: ratio * T1_GAIN_HIGH,
    };
  }

  const weeksAfterT1 = week - T1_END_WEEK;
  return {
    low: T1_GAIN_LOW + weeksAfterT1 * cat.weeklyLow,
    high: T1_GAIN_HIGH + weeksAfterT1 * cat.weeklyHigh,
  };
}

// Returns weeks (fractional) between LMP and a given date.
function pregnancyWeek(lmpISO, dateISO) {
  const lmp = new Date(lmpISO + "T00:00:00");
  const d = new Date(dateISO + "T00:00:00");
  const days = (d - lmp) / 86400000;
  return days / 7;
}

// Convert fractional weeks to "Week N, Day D" display.
function weekDayLabel(weeksFractional) {
  const w = Math.floor(weeksFractional);
  const d = Math.floor((weeksFractional - w) * 7);
  return { week: w, day: d };
}

window.Norms = {
  NORMS,
  bmi,
  categoryFor,
  expectedGain,
  pregnancyWeek,
  weekDayLabel,
  T1_END_WEEK,
};
