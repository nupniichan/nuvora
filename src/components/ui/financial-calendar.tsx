import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Animated,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { Card } from '@/components/ui/card';
import { useTransactionEditor } from '@/components/ui/transaction-edit-modal';
import { Colors } from '@/constants/theme';
import {
  CalendarDayData,
  MonthSummary,
  getCalendarMonthData,
  getYearMonthlySummaries,
} from '@/features/insights/calendar-data';
import { groupTransactionsByCategory } from '@/features/insights/category-transactions';
import { isEditableTransaction } from '@/features/transactions/transaction-queries';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { formatDateDisplay, formatYMD, getCalendarMatrix } from '@/shared/date-utils';
import { MaterialIconName, resolveMaterialIcon } from '@/shared/material-icons';
import { formatCompactMoney, formatMoney } from '@/shared/money';

import { createFinancialCalendarStyles } from './financial-calendar/financial-calendar.styles';
import { MonthCategoryList } from './financial-calendar/month-category-list';

type CalendarSubView = 'grid' | 'day' | 'month';

interface Props {
  year: number;
  month: number;
  currency: string;
  onSelectMonth: (month: number) => void;
  onDataChanged: () => void | Promise<void>;
}

export function FinancialCalendar({ year, month, currency, onSelectMonth, onDataChanged }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { locale, localeTag } = useLocale();
  const styles = useThemedStyles(createFinancialCalendarStyles);
  const dataKey = `${currency}-${year}-${month}`;

  const [subView, setSubView] = useState<CalendarSubView>('grid');
  const [dayMap, setDayMap] = useState<Map<string, CalendarDayData>>(new Map());
  const [monthSummaries, setMonthSummaries] = useState<MonthSummary[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [pressedDate, setPressedDate] = useState<string | null>(null);
  const [collapsedMonthKey, setCollapsedMonthKey] = useState<string | null>(null);
  const requestId = useRef(0);
  const [detailAnim] = useState(() => new Animated.Value(0));

  const loadData = useCallback(async () => {
    const request = ++requestId.current;
    try {
      const [dayData, yearData] = await Promise.all([
        getCalendarMonthData(year, month, currency),
        getYearMonthlySummaries(year, currency),
      ]);
      if (request !== requestId.current) return;
      setDayMap(dayData);
      setMonthSummaries(yearData);
      setLoadedKey(`${currency}-${year}-${month}`);
      setErrorKey(null);
    } catch {
      if (request === requestId.current) setErrorKey(`${currency}-${year}-${month}`);
    }
  }, [year, month, currency]);

  // Reloads on focus too, so entries added or edited on another screen show up here.
  useFocusEffect(
    useCallback(() => {
      void loadData();
      return () => {
        requestId.current++;
      };
    }, [loadData])
  );

  const { openEditor, editor } = useTransactionEditor(async () => {
    await Promise.all([loadData(), onDataChanged()]);
  });

  const loadError = errorKey === dataKey;
  const isMonthReady = loadedKey === dataKey;
  // Changing month inside the same year keeps the year list on screen.
  const isYearReady = loadedKey?.startsWith(`${currency}-${year}-`) ?? false;
  const loading = !loadError && !(subView === 'month' ? isYearReady : isMonthReady);
  const selectedDate = pressedDate?.startsWith(formatYMD(year, month, 1).slice(0, 8))
    ? pressedDate
    : null;

  useEffect(() => {
    if (selectedDate) {
      detailAnim.setValue(0);
      Animated.timing(detailAnim, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    }
  }, [selectedDate, detailAnim]);

  const calendarWeeks = useMemo(() => {
    const days = getCalendarMatrix(year, month);
    return Array.from({ length: days.length / 7 }, (_, week) => days.slice(week * 7, week * 7 + 7));
  }, [year, month]);
  const weekdays = t('calendar.weekdays', { returnObjects: true }) as string[];
  const selectedDayData = selectedDate ? dayMap.get(selectedDate) : undefined;

  const sortedDays = useMemo(
    () => Array.from(dayMap.entries()).sort(([a], [b]) => b.localeCompare(a)),
    [dayMap]
  );

  const maxMonthAmount = useMemo(
    () => Math.max(...monthSummaries.map((s) => Math.max(s.totalIncome, s.totalExpense)), 1),
    [monthSummaries]
  );

  const handleDayPress = (dateStr: string, isCurrentMonth: boolean) => {
    if (!isCurrentMonth) return;
    setPressedDate((prev) => (prev === dateStr ? null : dateStr));
  };

  const subViewButtons: { key: CalendarSubView; label: string; icon: MaterialIconName }[] = [
    { key: 'grid', label: t('calendar.viewGrid'), icon: 'calendar-month' },
    { key: 'day', label: t('calendar.viewDay'), icon: 'view-list' },
    { key: 'month', label: t('calendar.viewMonth'), icon: 'bar-chart' },
  ];

  const monthNames = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) =>
        new Intl.DateTimeFormat(localeTag, { month: 'short' }).format(new Date(year, i, 1))
      ),
    [year, localeTag]
  );

  const categoryGroups = useMemo(() => groupTransactionsByCategory(dayMap), [dayMap]);
  const monthLabel = new Intl.DateTimeFormat(localeTag, {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, 1));

  const renderTxRow = (tx: CalendarDayData['transactions'][number]) => (
    <TouchableOpacity
      key={tx.id}
      accessibilityRole="button"
      accessibilityHint={isEditableTransaction(tx) ? t('transactions.tapToEdit') : undefined}
      activeOpacity={0.75}
      disabled={!isEditableTransaction(tx)}
      onPress={() => openEditor(tx.id)}
      style={styles.txRow}
    >
      <View style={[styles.txIcon, { backgroundColor: theme.backgroundElement }]}>
        <MaterialIcons
          name={resolveMaterialIcon(
            tx.categoryIcon,
            tx.type === 'income' ? 'arrow-downward' : 'arrow-upward'
          )}
          size={16}
          color={tx.categoryColor || (tx.type === 'income' ? Colors.income : Colors.expense)}
        />
      </View>
      <View style={styles.txInfo}>
        <Text style={styles.txName} numberOfLines={1}>
          {tx.categoryName ||
            (tx.type === 'income' ? t('calendar.income') : t('calendar.expense'))}
        </Text>
        {tx.note || tx.groupName ? (
          <Text style={styles.txNote} numberOfLines={1}>
            {tx.note || tx.groupName}
          </Text>
        ) : null}
      </View>
      <Text
        style={[styles.txAmount, { color: tx.type === 'income' ? Colors.income : Colors.expense }]}
      >
        {tx.type === 'income' ? '+' : '-'}
        {formatMoney(tx.amount, tx.currency)}
      </Text>
    </TouchableOpacity>
  );

  const renderDaySummaryRow = (data: CalendarDayData) => (
    <View style={styles.daySummaryRow}>
      <View style={styles.daySumItem}>
        <Text style={styles.daySumLabel}>{t('calendar.income')}</Text>
        <Text style={[styles.daySumValue, { color: Colors.income }]}>
          {data.totalIncome > 0 ? `+${formatMoney(data.totalIncome, currency)}` : '—'}
        </Text>
      </View>
      <View style={styles.daySumDivider} />
      <View style={styles.daySumItem}>
        <Text style={styles.daySumLabel}>{t('calendar.expense')}</Text>
        <Text style={[styles.daySumValue, { color: Colors.expense }]}>
          {data.totalExpense > 0 ? `-${formatMoney(data.totalExpense, currency)}` : '—'}
        </Text>
      </View>
      <View style={styles.daySumDivider} />
      <View style={styles.daySumItem}>
        <Text style={styles.daySumLabel}>{t('calendar.net')}</Text>
        <Text
          style={[
            styles.daySumValue,
            { color: data.netBalance >= 0 ? Colors.income : Colors.expense },
          ]}
        >
          {data.netBalance >= 0 ? '+' : ''}
          {formatMoney(data.netBalance, currency)}
        </Text>
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      <View style={styles.subViewToggle}>
        {subViewButtons.map((btn) => (
          <TouchableOpacity
            key={btn.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: subView === btn.key }}
            style={[styles.subViewBtn, subView === btn.key && styles.subViewBtnActive]}
            onPress={() => {
              setSubView(btn.key);
              setPressedDate(null);
            }}
          >
            <MaterialIcons
              name={btn.icon}
              size={13}
              color={subView === btn.key ? Colors.primaryStrong : theme.textSecondary}
            />
            <Text style={[styles.subViewLabel, subView === btn.key && styles.subViewLabelActive]}>
              {btn.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator color={Colors.primaryStrong} />
        </View>
      )}

      {loadError && (
        <TouchableOpacity accessibilityRole="button" onPress={loadData} style={styles.errorContainer}>
          <Text style={styles.errorText}>
            {t('charts.loadError')} · {t('common.retry')}
          </Text>
        </TouchableOpacity>
      )}

      {!loading && !loadError && (
        <>
          {subView === 'grid' && (
            <>
              <View style={styles.weekdayRow}>
                {weekdays.map((label, idx) => (
                  <View key={idx} style={styles.weekdayCell}>
                    <Text style={[styles.weekdayLabel, idx === 0 && styles.sundayLabel]}>
                      {label}
                    </Text>
                  </View>
                ))}
              </View>

              <View style={styles.calendarGrid}>
                {calendarWeeks.map((week) => (
                  <View key={week[0].dateStr} style={styles.calendarWeek}>
                    {week.map((day) => {
                      const data = dayMap.get(day.dateStr);
                      const isSelected = selectedDate === day.dateStr;
                      const hasIncome = data && data.totalIncome > 0;
                      const hasExpense = data && data.totalExpense > 0;
                      const isSunday = new Date(day.year, day.month - 1, day.day).getDay() === 0;

                      return (
                        <TouchableOpacity
                          key={day.dateStr}
                          activeOpacity={day.isCurrentMonth ? 0.75 : 1}
                          style={[
                            styles.dayCell,
                            isSelected && styles.dayCellSelected,
                            day.isToday && !isSelected && styles.dayCellToday,
                          ]}
                          onPress={() => handleDayPress(day.dateStr, day.isCurrentMonth)}
                          accessibilityRole="button"
                          accessibilityLabel={day.dateStr}
                          accessibilityState={{ selected: isSelected }}
                        >
                          <Text
                            style={[
                              styles.dayNumber,
                              !day.isCurrentMonth && styles.dayNumberOtherMonth,
                              day.isToday && styles.dayNumberToday,
                              isSelected && styles.dayNumberSelected,
                              isSunday && day.isCurrentMonth && !isSelected && styles.dayNumberSunday,
                            ]}
                          >
                            {day.day}
                          </Text>
                          {day.isCurrentMonth && (hasIncome || hasExpense) && (
                            <View style={styles.dotRow}>
                              {hasIncome && <View style={[styles.dot, styles.incomeDot]} />}
                              {hasExpense && <View style={[styles.dot, styles.expenseDot]} />}
                            </View>
                          )}
                          {day.isCurrentMonth && data && (
                            <View style={styles.amountBadges}>
                              {data.totalIncome > 0 && (
                                <Text style={styles.incomeAmount} numberOfLines={1}>
                                  +{formatCompactMoney(data.totalIncome, currency, localeTag)}
                                </Text>
                              )}
                              {data.totalExpense > 0 && (
                                <Text style={styles.expenseAmount} numberOfLines={1}>
                                  -{formatCompactMoney(data.totalExpense, currency, localeTag)}
                                </Text>
                              )}
                            </View>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ))}
              </View>

              <View style={styles.legend}>
                <View style={styles.legendItem}>
                  <View style={[styles.dot, styles.incomeDot]} />
                  <Text style={styles.legendLabel}>{t('calendar.income')}</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.dot, styles.expenseDot]} />
                  <Text style={styles.legendLabel}>{t('calendar.expense')}</Text>
                </View>
              </View>

              {selectedDate && (
                <Animated.View
                  style={[
                    styles.detailPanel,
                    {
                      opacity: detailAnim,
                      transform: [
                        {
                          translateY: detailAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [12, 0],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  <Card style={styles.detailCard}>
                    <View style={styles.detailHeader}>
                      <Text style={styles.detailDateLabel}>
                        {formatDateDisplay(selectedDate, locale)}
                      </Text>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={t('common.close')}
                        onPress={() => setPressedDate(null)}
                        style={styles.closeBtn}
                      >
                        <MaterialIcons name="close" size={18} color={theme.textSecondary} />
                      </TouchableOpacity>
                    </View>
                    {selectedDayData ? (
                      <>
                        {renderDaySummaryRow(selectedDayData)}
                        <View style={styles.detailDivider} />
                        <ScrollView
                          style={styles.txList}
                          nestedScrollEnabled
                          showsVerticalScrollIndicator={false}
                        >
                          {selectedDayData.transactions.map(renderTxRow)}
                        </ScrollView>
                      </>
                    ) : (
                      <View style={styles.emptyDay}>
                        <MaterialIcons name="event-available" size={28} color={theme.border} />
                        <Text style={styles.emptyDayText}>{t('calendar.noTransactions')}</Text>
                      </View>
                    )}
                  </Card>
                </Animated.View>
              )}

              <MonthCategoryList
                title={t('calendar.categoriesInMonth', { month: monthLabel })}
                groups={categoryGroups}
                currency={currency}
                onPressTransaction={openEditor}
              />
            </>
          )}

          {subView === 'day' && (
            <>
              {sortedDays.length === 0 ? (
                <View style={styles.emptyDay}>
                  <MaterialIcons name="event-note" size={32} color={theme.border} />
                  <Text style={styles.emptyDayText}>{t('calendar.noTransactionsMonth')}</Text>
                </View>
              ) : (
                sortedDays.map(([dateStr, data]) => (
                  <Card key={dateStr} style={styles.dayListCard}>
                    <Text style={styles.dayListDate}>{formatDateDisplay(dateStr, locale)}</Text>
                    <View style={styles.dayListMeta}>
                      {data.totalIncome > 0 && (
                        <Text style={[styles.dayListMetaText, { color: Colors.income }]}>
                          {t('calendar.income')} +{formatMoney(data.totalIncome, currency)}
                        </Text>
                      )}
                      {data.totalExpense > 0 && (
                        <Text style={[styles.dayListMetaText, { color: Colors.expense }]}>
                          {t('calendar.expense')} -{formatMoney(data.totalExpense, currency)}
                        </Text>
                      )}
                    </View>
                    <View style={styles.detailDivider} />
                    {[...data.transactions]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map(renderTxRow)}
                  </Card>
                ))
              )}
            </>
          )}

          {subView === 'month' && (
            <>
              <Text style={styles.monthHint}>{t('calendar.monthHint')}</Text>
              {monthSummaries.map((ms) => {
                const isCurrentMonth = ms.year === year && ms.month === month;
                const isExpanded = isCurrentMonth && collapsedMonthKey !== dataKey;
                const hasData = ms.totalIncome > 0 || ms.totalExpense > 0;
                const incomeWidth = Math.round((ms.totalIncome / maxMonthAmount) * 100);
                const expenseWidth = Math.round((ms.totalExpense / maxMonthAmount) * 100);

                return (
                  <View key={`${ms.year}-${ms.month}`} style={styles.monthBlock}>
                    <Card
                      variant="outlined"
                      style={[styles.monthCard, isCurrentMonth && styles.monthCardCurrent]}
                    >
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityState={{ expanded: isExpanded }}
                        activeOpacity={0.8}
                        style={styles.monthCardPressable}
                        onPress={() => {
                          if (isCurrentMonth) {
                            setCollapsedMonthKey((prev) => (prev === dataKey ? null : dataKey));
                          } else {
                            setCollapsedMonthKey(null);
                            onSelectMonth(ms.month);
                          }
                        }}
                      >
                        <View style={styles.monthCardRow}>
                          <Text
                            style={[
                              styles.monthCardLabel,
                              isCurrentMonth && styles.monthCardLabelCurrent,
                            ]}
                            numberOfLines={1}
                          >
                            {monthNames[ms.month - 1]}
                          </Text>
                          <View style={styles.monthBarsContainer}>
                            <View style={styles.monthBarTrack}>
                              {ms.totalIncome > 0 && (
                                <View
                                  style={[
                                    styles.monthBar,
                                    styles.incomeBar,
                                    { width: `${incomeWidth}%` },
                                  ]}
                                />
                              )}
                            </View>
                            <View style={styles.monthBarTrack}>
                              {ms.totalExpense > 0 && (
                                <View
                                  style={[
                                    styles.monthBar,
                                    styles.expenseBar,
                                    { width: `${expenseWidth}%` },
                                  ]}
                                />
                              )}
                            </View>
                          </View>
                          <View style={styles.monthAmounts}>
                            {hasData ? (
                              <>
                                {ms.totalIncome > 0 && (
                                  <Text
                                    style={[styles.monthAmountText, { color: Colors.income }]}
                                    numberOfLines={1}
                                  >
                                    +{formatCompactMoney(ms.totalIncome, currency, localeTag)}
                                  </Text>
                                )}
                                {ms.totalExpense > 0 && (
                                  <Text
                                    style={[styles.monthAmountText, { color: Colors.expense }]}
                                    numberOfLines={1}
                                  >
                                    -{formatCompactMoney(ms.totalExpense, currency, localeTag)}
                                  </Text>
                                )}
                              </>
                            ) : (
                              <Text style={styles.monthAmountEmpty}>—</Text>
                            )}
                          </View>
                          <MaterialIcons
                            name={isExpanded ? 'expand-less' : 'expand-more'}
                            size={18}
                            color={theme.textSecondary}
                          />
                        </View>
                      </TouchableOpacity>
                    </Card>
                    {isExpanded &&
                      (isMonthReady ? (
                        <MonthCategoryList
                          title={t('calendar.categoriesInMonth', { month: monthLabel })}
                          groups={categoryGroups}
                          currency={currency}
                          onPressTransaction={openEditor}
                        />
                      ) : (
                        <ActivityIndicator color={Colors.primaryStrong} />
                      ))}
                  </View>
                );
              })}
            </>
          )}
        </>
      )}
      {editor}
    </View>
  );
}
