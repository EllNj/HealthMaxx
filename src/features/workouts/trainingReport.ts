import Papa from 'papaparse';

export type ReportRow = {
  id: string;
  session_id: string;
  set_number: number;
  reps: number | null;
  weight_kg: number | null;
  rpe: number | null;
  is_warmup: boolean;
  exercise: { name: string; muscle_group: string | null };
  session: { name: string | null; started_at: string; ended_at: string; notes: string | null };
};

/** Count direct working sets only; primary muscle labels are not recovery estimates. */
export function summarizeTraining(rows: ReportRow[]) {
  const sessions = new Set<string>();
  const muscles = new Map<string, number>();
  let volumeKg = 0;
  let workingSets = 0;
  for (const row of rows) {
    sessions.add(row.session_id);
    if (row.is_warmup) continue;
    workingSets++;
    const muscle = row.exercise.muscle_group ?? 'uncategorised';
    muscles.set(muscle, (muscles.get(muscle) ?? 0) + 1);
    volumeKg += (row.reps ?? 0) * (row.weight_kg ?? 0);
  }
  return {
    sessions: sessions.size,
    workingSets,
    volumeKg,
    muscles: [...muscles].sort((a, b) => b[1] - a[1]),
  };
}

export function trainingCsv(rows: ReportRow[]) {
  return Papa.unparse(
    rows.map((row) => ({
      Date: row.session.started_at,
      'Workout Name': row.session.name ?? 'Workout',
      Duration: Math.max(
        0,
        Math.round((Date.parse(row.session.ended_at) - Date.parse(row.session.started_at)) / 1000),
      ),
      'Exercise Name': row.exercise.name,
      'Set Order': row.set_number,
      Weight: row.weight_kg ?? '',
      'Weight Unit': 'kg',
      Reps: row.reps ?? '',
      RPE: row.rpe ?? '',
      Notes: '',
      'Workout Notes': row.session.notes ?? '',
      Warmup: row.is_warmup,
    })),
    { escapeFormulae: true },
  );
}
