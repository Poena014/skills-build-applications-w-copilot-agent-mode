import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';

type LeaderboardEntry = { teamName: string; totalPoints: number; rank: number };

export default function Leaderboard() {
  const [entries, setEntries] = useState<LeaderboardEntry[]>();
  const [error, setError] = useState('');

  useEffect(() => {
    getJson<{ leaderboard: LeaderboardEntry[] }>('/api/leaderboard')
      .then((data) => setEntries(data.leaderboard))
      .catch(() => setError('Unable to load leaderboard.'));
  }, []);

  return <section className="card h-100"><div className="card-body">
    <h2 className="h4">Leaderboard</h2>
    {error ? <p role="alert">{error}</p> : !entries ? <p role="status">Loading leaderboard...</p> :
      entries.length === 0 ? <p>No leaderboard rankings available.</p> :
      <ol className="list-group list-group-numbered">{entries.map((entry) =>
        <li className="list-group-item" key={entry.teamName}>
          {entry.teamName}: {entry.totalPoints} points
        </li>)}</ol>}
  </div></section>;
}
