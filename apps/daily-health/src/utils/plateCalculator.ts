export type PlateCount = {
    weight: number;
    count: number;
};

export type PlateCalculationResult = {
    plates: PlateCount[];
    remainder: number;
    weightPerSide: number;
    loadedWeight: number;
    difference: number;
};

export const calculatePlates = (
    targetWeight: number,
    barWeight: number,
    availablePlates: number[] = [20, 10, 5, 2.5, 1.25]
): PlateCalculationResult => {
    const netWeight = Math.max(0, targetWeight - barWeight);
    const weightPerSide = netWeight / 2;
    const precision = 100;
    const sortedPlates = [...new Set(availablePlates.filter((weight) => weight > 0))].sort((a, b) => b - a);
    const plateUnits = sortedPlates.map((weight) => Math.round(weight * precision));
    const targetUnits = Math.round(weightPerSide * precision);
    const maxPlateUnits = Math.max(...plateUnits, 0);
    const maxUnits = targetUnits + maxPlateUnits;
    const minimumPlateCounts = Array<number>(maxUnits + 1).fill(Infinity);
    const previousPlateIndex = Array<number>(maxUnits + 1).fill(-1);

    minimumPlateCounts[0] = 0;
    for (let total = 1; total <= maxUnits; total += 1) {
        plateUnits.forEach((plateUnit, index) => {
            if (plateUnit <= total && minimumPlateCounts[total - plateUnit] + 1 < minimumPlateCounts[total]) {
                minimumPlateCounts[total] = minimumPlateCounts[total - plateUnit] + 1;
                previousPlateIndex[total] = index;
            }
        });
    }

    let selectedUnits = 0;
    for (let offset = 0; offset <= maxUnits; offset += 1) {
        const lowerCandidate = targetUnits - offset;
        if (lowerCandidate >= 0 && minimumPlateCounts[lowerCandidate] !== Infinity) {
            selectedUnits = lowerCandidate;
            break;
        }
        const upperCandidate = targetUnits + offset;
        if (upperCandidate <= maxUnits && minimumPlateCounts[upperCandidate] !== Infinity) {
            selectedUnits = upperCandidate;
            break;
        }
    }

    const counts = Array<number>(sortedPlates.length).fill(0);
    for (let remaining = selectedUnits; remaining > 0;) {
        const plateIndex = previousPlateIndex[remaining];
        if (plateIndex < 0) break;
        counts[plateIndex] += 1;
        remaining -= plateUnits[plateIndex];
    }

    const plates = sortedPlates
        .map((weight, index) => ({ weight, count: counts[index] }))
        .filter((plate) => plate.count > 0);
    const loadedWeight = Math.round((barWeight + (selectedUnits / precision) * 2) * precision) / precision;
    const remainder = Math.round((weightPerSide - selectedUnits / precision) * precision) / precision;
    const difference = Math.round(Math.abs(targetWeight - loadedWeight) * precision) / precision;

    return {
        plates,
        remainder,
        weightPerSide,
        loadedWeight,
        difference,
    };
};

export const formatPlateSummary = (result: PlateCalculationResult): string => {
    if (result.plates.length === 0) {
        return '빈 봉';
    }
    return result.plates
        .map((p) => `${p.weight}kg×${p.count}`)
        .join('\n');
};
