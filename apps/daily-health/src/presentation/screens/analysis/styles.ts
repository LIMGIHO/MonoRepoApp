import { StyleSheet } from 'react-native';

export const analysisStyles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#050607',
  },
  scrollContent: {
    paddingBottom: 32,
  },
  headerRow: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderColor: '#0D1424',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  screenTitle: {
    color: '#F9FAFB',
    fontSize: 22,
    fontWeight: '700',
  },
  screenSubtitle: {
    marginTop: 4,
    color: '#94A3B8',
    fontSize: 13,
  },
  periodRow: {
    flexDirection: 'row',
    gap: 6,
  },
  periodChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  periodChipActive: {
    borderColor: '#3B82F6',
    backgroundColor: '#1E3A8A66',
  },
  periodChipLabel: {
    color: '#94A3B8',
    fontSize: 12,
  },
  periodChipLabelActive: {
    color: '#F9FAFB',
    fontWeight: '600',
  },
  section: {
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 12,
  },
  sectionTitle: {
    color: '#F9FAFB',
    fontSize: 16,
    fontWeight: '700',
  },
  volumeChartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    minHeight: 90,
    paddingBottom: 8,
  },
  volumeBarWrapper: {
    width: 32,
    marginRight: 6,
    alignItems: 'center',
  },
  volumeBarBackground: {
    width: '100%',
    height: 70,
    borderRadius: 4,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1F2937',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  volumeBarFill: {
    width: '100%',
    borderRadius: 4,
    backgroundColor: '#3B82F6',
  },
  volumeBarValue: {
    marginTop: 6,
    color: '#F9FAFB',
    fontSize: 10,
    fontWeight: '600',
  },
  volumeBarLabel: {
    marginTop: 2,
    fontSize: 10,
    color: '#94A3B8',
  },
  emptyHint: {
    color: '#94A3B8',
    fontSize: 13,
  },
  trendChartWrapper: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: '#0B1220',
  },
  trendChartInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  trendAxis: {
    alignItems: 'flex-end',
    gap: 32,
  },
  trendAxisLabel: {
    color: '#9CA3AF',
    fontSize: 11,
  },
  trendPlot: {
    flex: 1,
  },
  trendLabelRow: {
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  trendLabel: {
    color: '#9CA3AF',
    fontSize: 11,
  },
  chartHelperText: {
    marginTop: 6,
    color: '#94A3B8',
    fontSize: 12,
  },
  placeholderCard: {
    margin: 24,
    padding: 20,
    borderRadius: 20,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  placeholderTitle: {
    color: '#F9FAFB',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 6,
  },
  placeholderSubtitle: {
    color: '#94A3B8',
    fontSize: 14,
  },
  chartCard: {
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#0B1220',
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  heatmapLegend: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendBox: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
  legendLabel: {
    color: '#94A3B8',
    fontSize: 10,
  },
});

export type AnalysisStyles = typeof analysisStyles;
