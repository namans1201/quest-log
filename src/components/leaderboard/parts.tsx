import { AvatarIcon } from "@/components/players/AvatarStage";
import type { LeaderPlayer } from "@/lib/leaderboard";

/** Yesterday's top scorer. */
export function Crown() {
  return (
    <svg
      width="18"
      height="12"
      viewBox="0 0 9 6"
      shapeRendering="crispEdges"
      role="img"
      aria-label="yesterday's champion"
      className="inline-block shrink-0"
    >
      <title>Yesterday&apos;s champion</title>
      <path fill="#0E2A33" d="M0 0h1v6H0zM8 0h1v6H8zM4 0h1v1H4zM1 1h1v1H1zM7 1h1v1H7zM3 1h1v1H3zM5 1h1v1H5zM2 2h1v1H2zM6 2h1v1H6zM1 5h7v1H1z" />
      <path fill="#FFD166" d="M4 1h1v4H4zM1 2h1v3H1zM7 2h1v3H7zM3 2h1v3H3zM5 2h1v3H5zM2 3h1v2H2zM6 3h1v2H6z" />
    </svg>
  );
}

export type Column<T> = { head: string; cell: (row: T) => React.ReactNode };

/** A ranked table: rank, player, then the given number columns. */
export function RankTable<T>({
  caption,
  rows,
  columns,
  meId,
  champions,
}: {
  caption: string;
  rows: { rank: number; player: LeaderPlayer; row: T }[];
  columns: Column<T>[];
  meId: string | null;
  champions: Set<string>;
}) {
  return (
    <table className="w-full table-fixed border-collapse text-left">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="font-pixel text-xs text-lagoon">
          <th scope="col" className="w-9 py-1 pl-2 font-normal">
            <span aria-hidden>#</span>
            <span className="sr-only">Rank</span>
          </th>
          <th scope="col" className="py-1 font-normal">
            Player
          </th>
          {columns.map((c) => (
            <th key={c.head} scope="col" className="w-[68px] py-1 pr-2 text-right font-normal break-words sm:w-28">
              {c.head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ rank, player, row }) => {
          const me = player.playerId === meId;
          return (
            <tr key={player.playerId} className="border-t-2 border-abyss/20" style={me ? { background: "#B9E4E5" } : undefined}>
              <td className="py-1.5 pl-2 font-digits text-2xl">{rank}</td>
              <th scope="row" className="py-1.5 font-normal">
                <span className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                  <span className="flex w-9 shrink-0 justify-center">
                    <AvatarIcon avatar={player.avatar} accent={player.color} scale={2} />
                  </span>
                  <span className="truncate font-pixel" style={me ? { fontWeight: 700 } : undefined}>
                    {player.name}
                  </span>
                  {me && <span className="sr-only"> (you)</span>}
                  {champions.has(player.playerId) && <Crown />}
                </span>
              </th>
              {columns.map((c) => (
                <td key={c.head} className="py-1.5 pr-2 text-right font-digits text-2xl">
                  {c.cell(row)}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
