import { nextOccurrenceDate } from "@/lib/date-utils";

// What GIVIT knows and is doing for you, worked out from the saved people:
// how much memory it holds, what is coming up, and where the memory is thin.
// Shown inside the brain section on the dashboard (brain-journey.tsx).

type Occasion = { label: string; date: string };
export type Insight = {
  peopleCount: number;
  interestCount: number;
  lovedCount: number;
  upcoming: { name: string; label: string; date: string; daysUntil: number }[];
  needsDetail: string[];
};

export function computeInsights(rows: any[]): Insight {
  const today = new Date();
  let interestCount = 0;
  let lovedCount = 0;
  const upcoming: Insight["upcoming"] = [];
  const needsDetail: string[] = [];

  for (const row of rows) {
    const interests: string[] = row.interests ?? [];
    interestCount += interests.length;
    if (interests.length === 0) needsDetail.push(row.name);

    const notes: string = row.notes ?? "";
    lovedCount += notes.split("\n").filter((line: string) => line.trim().startsWith("Liked:")).length;

    const occasions: Occasion[] = (row.gift_occasions ?? []).map((occ: any) => ({ label: occ.occasion, date: occ.occasion_date }));
    for (const occ of occasions) {
      if (!occ.date) continue;
      const parsed = nextOccurrenceDate(occ.date, today);
      const daysUntil = Math.ceil((parsed.getTime() - today.getTime()) / 86400000);
      if (daysUntil >= 0 && daysUntil <= 45) {
        upcoming.push({ name: row.name, label: occ.label, date: occ.date, daysUntil });
      }
    }
  }

  upcoming.sort((a, b) => a.daysUntil - b.daysUntil);

  return { peopleCount: rows.length, interestCount, lovedCount, upcoming: upcoming.slice(0, 3), needsDetail: needsDetail.slice(0, 2) };
}
