import { type TrackingLog } from '@/app/actions/tracking';
import { formatDay, Section, WEEK_DAY_COUNT } from '@/components/report-sections';
import { TILE_COLORS } from '@/components/tile-styles';
import { formatAgo, startOfDay } from '@/components/tracking-format';
import { MILLISECONDS_PER_DAY } from '@/constants/time';

function getRecentMedicines(log: TrackingLog, since: number) {
  const byName = new Map<string, { count: number; lastGivenAt: number; name: string }>();
  for (const medicine of log.medicines) {
    const givenAt = new Date(medicine.givenAt).getTime();
    const key = medicine.name.toLowerCase();
    const entry = byName.get(key) ?? { count: 0, lastGivenAt: givenAt, name: medicine.name };
    entry.lastGivenAt = Math.max(entry.lastGivenAt, givenAt);
    if (givenAt >= since) {
      entry.count += 1;
    }

    byName.set(key, entry);
  }

  return [...byName.values()].sort((first, second) => second.lastGivenAt - first.lastGivenAt);
}

/**
 * Every medicine ever given, latest first: when it was last given, and how many doses fell in the charts' range.
 */
export function MedicineSection({
  log,
  now,
  rangeDayCount,
  rangeStart,
}: {
  readonly log: TrackingLog;
  readonly now: number;
  readonly rangeDayCount: number;
  readonly rangeStart: number;
}) {
  const medicines = getRecentMedicines(log, rangeStart);

  return (
    <Section title="Medicine">
      {medicines.length === 0 ? (
        <p className="text-faint text-sm">None given yet.</p>
      ) : (
        <table className="w-full border-collapse text-sm tabular-nums">
          <thead>
            <tr className="text-muted">
              <th className="py-1 text-left font-normal" scope="col">
                Medicine
              </th>
              <th className="py-1 text-right font-normal" scope="col">
                Last given
              </th>
              <th className="py-1 text-right font-normal" scope="col">
                Doses, {rangeDayCount}d
              </th>
            </tr>
          </thead>
          <tbody>
            {medicines.map((medicine) => (
              <tr className="border-foreground/10 border-t" key={medicine.name}>
                <th className={`py-1.5 text-left font-normal ${TILE_COLORS.medicine.label}`} scope="row">
                  {medicine.name}
                </th>
                <td className="py-1.5 text-right">
                  {now - medicine.lastGivenAt < MILLISECONDS_PER_DAY * WEEK_DAY_COUNT ? formatAgo(now - medicine.lastGivenAt) : formatDay(startOfDay(medicine.lastGivenAt))}
                </td>
                <td className="py-1.5 text-right">{medicine.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}
