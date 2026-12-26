import Box from '@mui/material/Box';
import type { DailyScore } from '../../api/models';
import { decimal } from './mastery-bands';

const DAY_MS = 86_400_000;
const shortDay = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const mediumDay = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});

function utcDay(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

export function ScoreTrend({ scores }: { scores: DailyScore[] }) {
  const days = [...scores].sort((left, right) =>
    left.date.localeCompare(right.date),
  );
  const first = days[0];
  const last = days.at(-1);
  const start = Date.parse(first?.date ?? '');
  const span = Math.max(DAY_MS, Date.parse(last?.date ?? '') - start);
  const points = days.map((day) => ({
    date: day.date,
    x: 40 + (300 * (Date.parse(day.date) - start)) / span,
    y: 120 - day.averageScore,
  }));

  return (
    <>
      <Box
        component="svg"
        viewBox="0 0 360 145"
        role="img"
        aria-label="Average score by UTC date, from zero to one hundred percent"
        sx={{
          display: 'block',
          width: 'min(100%, 540px)',
          '& text': { fill: 'var(--mui-palette-text-primary)', fontSize: 11 },
          '& .gridline': { stroke: 'var(--mui-palette-divider)' },
        }}
      >
        {[20, 70, 120].map((y) => (
          <line key={y} className="gridline" x1="40" x2="340" y1={y} y2={y} />
        ))}
        <text x="4" y="24">
          100%
        </text>
        <text x="4" y="74">
          50%
        </text>
        <text x="4" y="124">
          0%
        </text>
        <polyline
          points={points.map(({ x, y }) => `${x},${y}`).join(' ')}
          fill="none"
          stroke="var(--mui-palette-primary-main)"
          strokeWidth="2"
        />
        {points.map((point) => (
          <circle
            key={point.date}
            cx={point.x}
            cy={point.y}
            r="3"
            fill="var(--mui-palette-primary-main)"
          />
        ))}
        {first && (
          <text x="40" y="140">
            {shortDay.format(utcDay(first.date))}
          </text>
        )}
        {last && days.length > 1 && (
          <text x="340" y="140" textAnchor="end">
            {shortDay.format(utcDay(last.date))}
          </text>
        )}
      </Box>
      <Box
        component="details"
        sx={{
          '& summary': { cursor: 'pointer', my: 3 },
          '& table': { width: 1, borderCollapse: 'collapse' },
          '& caption': { textAlign: 'start', fontWeight: 600 },
          '& th, & td': {
            textAlign: 'start',
            borderBottom: 1,
            borderColor: 'divider',
            p: 2,
          },
        }}
      >
        <summary>Show score trend data</summary>
        <table>
          <caption>Average score by UTC date</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Average score</th>
              <th scope="col">Attempts</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.date}>
                <th scope="row">{mediumDay.format(utcDay(day.date))}</th>
                <td>{decimal.format(day.averageScore)}%</td>
                <td>{day.attempts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Box>
    </>
  );
}
