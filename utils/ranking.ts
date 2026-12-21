export function getCompetitionRank(
    score: number | null,
    scores: Array<number | null>
): number | null {
    if (score === null) return null;

    return (
        1 +
        scores.filter(
            (value): value is number =>
                value !== null && value > score
        ).length
    );
}

export function formatOrdinal(value: number | null): string {
    if (value === null || !Number.isFinite(value) || value <= 0) return "N/A";

    const rank = Math.floor(value);
    const remainder = rank % 100;

    if (remainder >= 11 && remainder <= 13) return `${rank}th`;

    switch (rank % 10) {
        case 1:
            return `${rank}st`;
        case 2:
            return `${rank}nd`;
        case 3:
            return `${rank}rd`;
        default:
            return `${rank}th`;
    }
}
