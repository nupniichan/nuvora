import { StyleSheet } from 'react-native';
import { Colors } from '@/constants/theme';

export const createChartsStyles = (theme: typeof Colors.light) =>
  StyleSheet.create({
  chartCard: {
    padding: 16,
    gap: 14,
  },
  chartHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  chartTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.text,
  },
  chartTotalValue: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.text,
  },
  emptyChartContainer: {
    paddingVertical: 24,
    alignItems: 'center',
    gap: 12,
  },
  emptyChartIcon: { width: 68, height: 68, borderRadius: 24, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  emptyChartText: {
    fontSize: 13,
    color: theme.textSecondary,
    textAlign: 'center',
  },
  breakdownList: {
    gap: 10,
    marginTop: 4,
  },
  breakdownItem: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  breakdownItemExpanded: {
    backgroundColor: theme.backgroundSelected,
  },
  breakdownRow: {
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  expandedContent: {
    paddingLeft: 36,
    paddingRight: 8,
    paddingBottom: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.border,
  },
  donut: { width: 208, height: 208, alignSelf: 'center' },
  donutCenter: { pointerEvents: 'none', position: 'absolute', top: 52, left: 52, width: 104, height: 104, alignItems: 'center', justifyContent: 'center', gap: 4 },
  donutValue: { fontSize: 32, fontWeight: '800', color: Colors.primaryStrong },
  donutLabel: { fontSize: 12, lineHeight: 17, color: theme.textSecondary, textAlign: 'center' },
  donutSelectedValue: { fontSize: 26, fontWeight: '800' },
  donutSelectedLabel: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: theme.text, textAlign: 'center' },
  breakdownLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  legendDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  legendName: {
    fontSize: 14,
    fontWeight: '500',
    color: theme.text,
    flex: 1,
  },
  legendNameHighlighted: {
    fontWeight: '700',
  },
  breakdownRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.text,
  },
  pctBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    minWidth: 38,
    alignItems: 'center',
    backgroundColor: theme.backgroundElement,
  },
  pctText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.textSecondary,
  },
  savingsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  savingsRateText: {
    fontSize: 12,
    fontWeight: '700',
  },
  cashflowBarGroup: {
    gap: 6,
  },
  cashflowBarLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cashflowBarLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.textSecondary,
  },
  cashflowBarValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  barTrack: {
    height: 8,
    backgroundColor: theme.backgroundElement,
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
  },
  cashflowFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  netLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.text,
  },
  netValue: {
    fontSize: 16,
    fontWeight: '800',
  },
});


export type ChartsStyles = ReturnType<typeof createChartsStyles>;
