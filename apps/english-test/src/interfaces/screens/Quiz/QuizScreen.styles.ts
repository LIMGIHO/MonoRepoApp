import Colors from '@shared/constants/Colors';
import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    padding: 16,
  },
  loaderContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
  },
  setupContainer: {
    flex: 1,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 10,
  },
  description: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 28,
  },
  periodOptions: {
    marginBottom: 32,
    gap: 12,
  },
  periodOption: {
    padding: 20,
    borderRadius: 14,
    borderWidth: 2,
  },
  periodOptionDisabled: {
    borderStyle: 'dashed',
  },
  periodLabel: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 4,
  },
  periodDescription: {
    fontSize: 14,
  },
  periodSubDescription: {
    fontSize: 12,
    marginTop: 4,
  },
  periodBadge: {
    fontSize: 12,
    marginTop: 8,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  difficultyContainer: {
    marginTop: 8,
  },
  difficultyOptions: {
    flexDirection: 'row',
    gap: 12,
  },
  difficultyOption: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 2,
  },
  difficultyOptionLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
  difficultyHelp: {
    fontSize: 12,
    marginTop: 6,
    textAlign: 'center',
  },
  startButtonContainer: {
    marginTop: 8,
  },
  helperText: {
    marginTop: 16,
    fontSize: 14,
    textAlign: 'center',
  },
  infoBanner: {
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  infoBannerText: {
    fontSize: 14,
    textAlign: 'center',
  },
  quizContainer: {
    flex: 1,
  },
  progressContainer: {
    marginBottom: 24,
  },
  progressText: {
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 8,
  },
  progressBar: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.light.tabIconDefault + '30',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: Colors.light.tint,
  },
  cacheHint: {
    marginTop: 8,
    fontSize: 12,
    textAlign: 'center',
  },
  questionCard: {
    marginBottom: 24,
  },
  questionTitle: {
    fontSize: 20,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 28,
  },
  questionHighlight: {
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 16,
  },
  optionsContainer: {
    gap: 12,
  },
  option: {
    padding: 16,
    borderRadius: 10,
    borderWidth: 2,
  },
  optionText: {
    fontSize: 16,
    textAlign: 'center',
  },
  navigationContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
  },
  resultContainer: {
    flex: 1,
  },
  resultTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 24,
  },
  scoreCard: {
    alignItems: 'center',
    marginBottom: 24,
    borderRadius: 16,
  },
  scoreNumber: {
    fontSize: 48,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  scoreDetail: {
    fontSize: 16,
    marginBottom: 8,
  },
  scoreHint: {
    fontSize: 13,
    textAlign: 'center',
  },
  reviewCard: {
    marginBottom: 24,
  },
  reviewTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 16,
  },
  reviewList: {
    maxHeight: 220,
  },
  reviewItem: {
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  reviewWord: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  reviewCorrect: {
    fontSize: 14,
    marginBottom: 2,
  },
  reviewUser: {
    fontSize: 14,
    marginBottom: 2,
  },
  definitionText: {
    fontSize: 13,
    lineHeight: 18,
  },
  noMistakes: {
    fontSize: 16,
    textAlign: 'center',
    padding: 16,
  },
  resultActions: {
    flexDirection: 'row',
    gap: 12,
  },
  levelContainer: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  bannerContainer: {
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
});
