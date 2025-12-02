export type PlateCount = {
    weight: number;
    count: number;
};

export type PlateCalculationResult = {
    plates: PlateCount[];
    remainder: number;
    weightPerSide: number;
};

export const calculatePlates = (
    targetWeight: number,
    barWeight: number,
    availablePlates: number[] = [20, 10, 5, 2.5, 1.25]
): PlateCalculationResult => {
    const netWeight = Math.max(0, targetWeight - barWeight);
    const weightPerSide = netWeight / 2;
    let remainingWeight = weightPerSide;
    const plates: PlateCount[] = [];

    // Sort plates descending
    const sortedPlates = [...availablePlates].sort((a, b) => b - a);

    for (const plateWeight of sortedPlates) {
        const count = Math.floor(remainingWeight / plateWeight);
        if (count > 0) {
            plates.push({ weight: plateWeight, count });
            remainingWeight -= count * plateWeight;
        }
    }

    // Round remainder to avoid floating point issues
    const remainder = Math.round(remainingWeight * 100) / 100;

    return {
        plates,
        remainder,
        weightPerSide,
    };
};

export const formatPlateSummary = (result: PlateCalculationResult): string => {
    if (result.plates.length === 0) {
        return '빈 봉';
    }
    return result.plates
        .map((p) => `${p.weight}kg x ${p.count}`)
        .join('\n');
};
