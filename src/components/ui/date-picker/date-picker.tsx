import { MaterialIcons } from '@expo/vector-icons';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Modal,
  Pressable,
  StyleProp,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';

import { Button } from '@/components/ui/button';
import { Colors } from '@/constants/theme';
import { useHoldRepeat } from '@/hooks/use-hold-repeat';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import {
  addDays,
  formatDateDisplay,
  formatDateISO,
  getCalendarMatrix,
  parseISODate,
} from '@/shared/date-utils';

import { CalendarMatrix } from './calendar-matrix';
import { parseDateString, parseTimeString } from './date-picker-utils';
import { createDatePickerStyles } from './date-picker.styles';
import { MonthYearGrid } from './month-year-grid';
import { TimePickerWheel } from './time-picker-wheel';

export interface DatePickerProps {
  value?: string | null;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  error?: string;
  helperText?: string;
  mode?: 'date' | 'datetime' | 'time';
  allowClear?: boolean;
  disabled?: boolean;
  minDate?: string;
  maxDate?: string;
  style?: StyleProp<ViewStyle>;
}

export function DatePicker({
  value,
  onChange,
  label,
  placeholder,
  error,
  helperText,
  mode = 'date',
  allowClear = false,
  disabled = false,
  minDate,
  maxDate,
  style,
}: DatePickerProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { locale } = useLocale();
  const styles = useThemedStyles(createDatePickerStyles);

  const [isOpen, setIsOpen] = useState(false);

  const initialDateString = useMemo(() => parseDateString(value), [value]);
  const initialTime = useMemo(() => parseTimeString(value), [value]);

  const [selectedDate, setSelectedDate] = useState<string>(initialDateString);
  const [selectedHour, setSelectedHour] = useState<number>(initialTime.hour);
  const [selectedMinute, setSelectedMinute] = useState<number>(initialTime.minute);

  const initialParsedDate = parseISODate(initialDateString);
  const [viewYear, setViewYear] = useState<number>(
    isNaN(initialParsedDate.year) ? new Date().getFullYear() : initialParsedDate.year
  );
  const [viewMonth, setViewMonth] = useState<number>(
    isNaN(initialParsedDate.month) ? new Date().getMonth() + 1 : initialParsedDate.month
  );
  const [pickerView, setPickerView] = useState<'calendar' | 'month-year'>('calendar');

  const todayDateString = useMemo(() => formatDateISO(new Date()), []);
  const yesterdayDateString = useMemo(() => addDays(todayDateString, -1), [todayDateString]);
  const sevenDaysAgoDateString = useMemo(() => addDays(todayDateString, -7), [todayDateString]);

  const minDateOnly = useMemo(() => {
    if (!minDate) return undefined;
    return minDate.includes('T') ? minDate.split('T')[0] : minDate.split(' ')[0];
  }, [minDate]);

  const maxDateOnly = useMemo(() => {
    if (!maxDate) return undefined;
    return maxDate.includes('T') ? maxDate.split('T')[0] : maxDate.split(' ')[0];
  }, [maxDate]);

  const minYear = minDateOnly ? parseInt(minDateOnly.split('-')[0], 10) : 1900;
  const minMonth = minDateOnly ? parseInt(minDateOnly.split('-')[1], 10) : 1;
  const maxYear = maxDateOnly ? parseInt(maxDateOnly.split('-')[0], 10) : 2100;
  const maxMonth = maxDateOnly ? parseInt(maxDateOnly.split('-')[1], 10) : 12;

  const canPrevMonth = useMemo(() => {
    if (!minDateOnly) return viewYear > 1900;
    const currentMetric = viewYear * 12 + viewMonth;
    const minMetric = minYear * 12 + minMonth;
    return currentMetric > minMetric;
  }, [minDateOnly, viewYear, viewMonth, minYear, minMonth]);

  const canNextMonth = useMemo(() => {
    if (!maxDateOnly) return viewYear < 2100;
    const currentMetric = viewYear * 12 + viewMonth;
    const maxMetric = maxYear * 12 + maxMonth;
    return currentMetric < maxMetric;
  }, [maxDateOnly, viewYear, viewMonth, maxYear, maxMonth]);

  const handleOpen = useCallback(() => {
    if (disabled) return;
    const current = parseDateString(value);
    const parsed = parseISODate(current);
    setSelectedDate(current);
    setViewYear(isNaN(parsed.year) ? new Date().getFullYear() : parsed.year);
    setViewMonth(isNaN(parsed.month) ? new Date().getMonth() + 1 : parsed.month);
    setPickerView('calendar');

    const parsedTime = parseTimeString(value);
    setSelectedHour(parsedTime.hour);
    setSelectedMinute(parsedTime.minute);

    setIsOpen(true);
  }, [disabled, value]);

  const handlePrevMonth = useCallback(() => {
    if (!canPrevMonth) return;
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((prev) => Math.max(minYear, prev - 1));
    } else {
      setViewMonth((prev) => prev - 1);
    }
  }, [canPrevMonth, viewMonth, minYear]);

  const handleNextMonth = useCallback(() => {
    if (!canNextMonth) return;
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((prev) => Math.min(maxYear, prev + 1));
    } else {
      setViewMonth((prev) => prev + 1);
    }
  }, [canNextMonth, viewMonth, maxYear]);

  const handleSelectDay = useCallback((dateStr: string) => {
    setSelectedDate(dateStr);
    const { year, month } = parseISODate(dateStr);
    if (!isNaN(year) && !isNaN(month)) {
      setViewYear(year);
      setViewMonth(month);
    }
  }, []);

  const handleSelectMonth = useCallback((monthNumber: number) => {
    setViewMonth(monthNumber);
    setPickerView('calendar');
  }, []);

  const handleIncrementHour = useCallback(() => {
    setSelectedHour((prev) => (prev >= 23 ? 0 : prev + 1));
  }, []);

  const handleDecrementHour = useCallback(() => {
    setSelectedHour((prev) => (prev <= 0 ? 23 : prev - 1));
  }, []);

  const handleIncrementMinute = useCallback(() => {
    setSelectedMinute((prev) => (prev >= 59 ? 0 : prev + 1));
  }, []);

  const handleDecrementMinute = useCallback(() => {
    setSelectedMinute((prev) => (prev <= 0 ? 59 : prev - 1));
  }, []);

  const handleSetTimeToNow = useCallback(() => {
    const now = new Date();
    setSelectedHour(now.getHours());
    setSelectedMinute(now.getMinutes());
  }, []);

  const hourIncProps = useHoldRepeat(handleIncrementHour);
  const hourDecProps = useHoldRepeat(handleDecrementHour);
  const minIncProps = useHoldRepeat(handleIncrementMinute);
  const minDecProps = useHoldRepeat(handleDecrementMinute);

  const handleConfirm = useCallback(() => {
    const formattedHour = String(selectedHour).padStart(2, '0');
    const formattedMinute = String(selectedMinute).padStart(2, '0');
    let finalValue = selectedDate;

    if (mode === 'datetime') {
      finalValue = `${selectedDate}T${formattedHour}:${formattedMinute}:00`;
    } else if (mode === 'time') {
      finalValue = `${formattedHour}:${formattedMinute}:00`;
    }

    onChange(finalValue);
    setIsOpen(false);
  }, [selectedDate, mode, selectedHour, selectedMinute, onChange]);

  const handleClear = useCallback(() => {
    onChange('');
    setIsOpen(false);
  }, [onChange]);

  const calendarDays = useMemo(() => {
    return getCalendarMatrix(viewYear, viewMonth, todayDateString);
  }, [viewYear, viewMonth, todayDateString]);

  const weekdays = useMemo(
    () => [
      t('datePicker.weekdays.sun'),
      t('datePicker.weekdays.mon'),
      t('datePicker.weekdays.tue'),
      t('datePicker.weekdays.wed'),
      t('datePicker.weekdays.thu'),
      t('datePicker.weekdays.fri'),
      t('datePicker.weekdays.sat'),
    ],
    [t]
  );

  const monthNames = useMemo(
    () => [
      t('datePicker.months.1'),
      t('datePicker.months.2'),
      t('datePicker.months.3'),
      t('datePicker.months.4'),
      t('datePicker.months.5'),
      t('datePicker.months.6'),
      t('datePicker.months.7'),
      t('datePicker.months.8'),
      t('datePicker.months.9'),
      t('datePicker.months.10'),
      t('datePicker.months.11'),
      t('datePicker.months.12'),
    ],
    [t]
  );

  const displayString = useMemo(() => {
    if (!value) return '';
    if (mode === 'time') {
      if (value.includes('T')) {
        return value.split('T')[1]?.slice(0, 5) || value;
      }
      return value.slice(0, 5);
    }
    return formatDateDisplay(value, locale);
  }, [value, locale, mode]);

  const isTodayDisabled = Boolean(
    (minDateOnly && todayDateString < minDateOnly) ||
      (maxDateOnly && todayDateString > maxDateOnly)
  );
  const isYesterdayDisabled = Boolean(
    (minDateOnly && yesterdayDateString < minDateOnly) ||
      (maxDateOnly && yesterdayDateString > maxDateOnly)
  );
  const isSevenDaysAgoDisabled = Boolean(
    (minDateOnly && sevenDaysAgoDateString < minDateOnly) ||
      (maxDateOnly && sevenDaysAgoDateString > maxDateOnly)
  );

  return (
    <View style={[styles.container, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}

      <TouchableOpacity
        accessibilityRole="button"
        hitSlop={8}
        style={[
          styles.inputButton,
          error ? styles.inputError : null,
          disabled ? styles.inputDisabled : null,
        ]}
        onPress={handleOpen}
        accessibilityLabel={label || (mode === 'time' ? t('datePicker.selectTime') : t('datePicker.selectDate'))}
        accessibilityValue={{ text: displayString }}
        accessibilityState={{ disabled, expanded: isOpen }}
        activeOpacity={0.7}
        disabled={disabled}
      >
        <MaterialIcons
          name={mode === 'time' ? 'access-time' : 'event'}
          size={20}
          color={value ? Colors.primaryDark : theme.textSecondary}
          style={styles.leftIcon}
        />

        <Text style={[styles.inputText, !value && styles.placeholderText]} numberOfLines={1}>
          {displayString ||
            placeholder ||
            (mode === 'time' ? t('datePicker.selectTime') : t('datePicker.placeholder'))}
        </Text>

        <View style={styles.rightActions}>
          {allowClear && Boolean(value) && !disabled && (
            <TouchableOpacity
              hitSlop={8}
              onPress={(event) => {
                event.stopPropagation();
                handleClear();
              }}
              style={styles.clearBtn}
              accessibilityRole="button"
              accessibilityLabel={t('datePicker.clear')}
            >
              <MaterialIcons name="close" size={16} color={theme.textSecondary} />
            </TouchableOpacity>
          )}
          <MaterialIcons name="arrow-drop-down" size={22} color={theme.textSecondary} />
        </View>
      </TouchableOpacity>

      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}

      <Modal visible={isOpen} transparent animationType="fade" onRequestClose={() => setIsOpen(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setIsOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(event) => event.stopPropagation()}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <MaterialIcons
                  name={mode === 'time' ? 'access-time' : 'calendar-month'}
                  size={22}
                  color={Colors.primaryDark}
                />
                <Text style={styles.modalTitle}>
                  {mode === 'datetime'
                    ? t('datePicker.selectDateTime')
                    : mode === 'time'
                      ? t('datePicker.selectTime')
                      : t('datePicker.selectDate')}
                </Text>
              </View>
              <TouchableOpacity
                hitSlop={8}
                style={styles.modalCloseBtn}
                onPress={() => setIsOpen(false)}
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
              >
                <MaterialIcons name="close" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>

            {mode !== 'time' && (
              <View style={styles.presetContainer}>
                <TouchableOpacity
                  accessibilityRole="button"
                  hitSlop={8}
                  style={[
                    styles.presetChip,
                    selectedDate === todayDateString && styles.presetChipActive,
                    isTodayDisabled && styles.presetChipDisabled,
                  ]}
                  disabled={isTodayDisabled}
                  onPress={() => handleSelectDay(todayDateString)}
                >
                  <Text
                    style={[
                      styles.presetText,
                      selectedDate === todayDateString && styles.presetTextActive,
                      isTodayDisabled && styles.presetTextDisabled,
                    ]}
                  >
                    {t('datePicker.today')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  accessibilityRole="button"
                  hitSlop={8}
                  style={[
                    styles.presetChip,
                    selectedDate === yesterdayDateString && styles.presetChipActive,
                    isYesterdayDisabled && styles.presetChipDisabled,
                  ]}
                  disabled={isYesterdayDisabled}
                  onPress={() => handleSelectDay(yesterdayDateString)}
                >
                  <Text
                    style={[
                      styles.presetText,
                      selectedDate === yesterdayDateString && styles.presetTextActive,
                      isYesterdayDisabled && styles.presetTextDisabled,
                    ]}
                  >
                    {t('datePicker.yesterday')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  accessibilityRole="button"
                  hitSlop={8}
                  style={[
                    styles.presetChip,
                    selectedDate === sevenDaysAgoDateString && styles.presetChipActive,
                    isSevenDaysAgoDisabled && styles.presetChipDisabled,
                  ]}
                  disabled={isSevenDaysAgoDisabled}
                  onPress={() => handleSelectDay(sevenDaysAgoDateString)}
                >
                  <Text
                    style={[
                      styles.presetText,
                      selectedDate === sevenDaysAgoDateString && styles.presetTextActive,
                      isSevenDaysAgoDisabled && styles.presetTextDisabled,
                    ]}
                  >
                    {t('datePicker.sevenDaysAgo')}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {mode !== 'time' && (
              <>
                <View style={styles.navRow}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    hitSlop={8}
                    style={[styles.navArrowBtn, !canPrevMonth && styles.navArrowBtnDisabled]}
                    disabled={!canPrevMonth}
                    onPress={handlePrevMonth}
                    accessibilityLabel={t('datePicker.previousMonth')}
                    accessibilityState={{ disabled: !canPrevMonth }}
                  >
                    <MaterialIcons
                      name="chevron-left"
                      size={24}
                      color={canPrevMonth ? theme.text : theme.border}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    accessibilityRole="button"
                    hitSlop={8}
                    style={styles.monthYearSelector}
                    onPress={() =>
                      setPickerView((prev) => (prev === 'calendar' ? 'month-year' : 'calendar'))
                    }
                  >
                    <Text style={styles.monthYearText}>
                      {monthNames[viewMonth - 1]} {viewYear}
                    </Text>
                    <MaterialIcons
                      name={pickerView === 'month-year' ? 'arrow-drop-up' : 'arrow-drop-down'}
                      size={20}
                      color={Colors.primaryDark}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    accessibilityRole="button"
                    hitSlop={8}
                    style={[styles.navArrowBtn, !canNextMonth && styles.navArrowBtnDisabled]}
                    disabled={!canNextMonth}
                    onPress={handleNextMonth}
                    accessibilityLabel={t('datePicker.nextMonth')}
                    accessibilityState={{ disabled: !canNextMonth }}
                  >
                    <MaterialIcons
                      name="chevron-right"
                      size={24}
                      color={canNextMonth ? theme.text : theme.border}
                    />
                  </TouchableOpacity>
                </View>

                {pickerView === 'month-year' ? (
                  <MonthYearGrid
                    viewYear={viewYear}
                    viewMonth={viewMonth}
                    minYear={minYear}
                    minMonth={minMonth}
                    maxYear={maxYear}
                    maxMonth={maxMonth}
                    monthNames={monthNames}
                    onChangeYear={setViewYear}
                    onSelectMonth={handleSelectMonth}
                  />
                ) : (
                  <CalendarMatrix
                    calendarDays={calendarDays}
                    weekdays={weekdays}
                    selectedDate={selectedDate}
                    minDateOnly={minDateOnly}
                    maxDateOnly={maxDateOnly}
                    onSelectDay={handleSelectDay}
                  />
                )}
              </>
            )}

            {(mode === 'datetime' || mode === 'time') && (
              <TimePickerWheel
                selectedHour={selectedHour}
                selectedMinute={selectedMinute}
                onSetTimeToNow={handleSetTimeToNow}
                hourIncProps={hourIncProps}
                hourDecProps={hourDecProps}
                minIncProps={minIncProps}
                minDecProps={minDecProps}
              />
            )}

            <View style={styles.modalFooter}>
              <View style={styles.selectedSummaryRow}>
                <Text style={styles.selectedSummaryLabel}>
                  {mode === 'time' ? `${t('datePicker.selectTime')}:` : `${t('datePicker.selectDate')}:`}
                </Text>
                <Text style={styles.selectedSummaryValue}>
                  {mode === 'time'
                    ? `${String(selectedHour).padStart(2, '0')}:${String(selectedMinute).padStart(2, '0')}`
                    : `${formatDateDisplay(selectedDate, locale)}${
                        mode === 'datetime'
                          ? ` ${String(selectedHour).padStart(2, '0')}:${String(selectedMinute).padStart(2, '0')}`
                          : ''
                      }`}
                </Text>
              </View>

              <View style={styles.footerButtons}>
                <TouchableOpacity
                  accessibilityRole="button"
                  hitSlop={8} style={styles.cancelButton} onPress={() => setIsOpen(false)}>
                  <Text style={styles.cancelButtonText}>{t('common.cancel')}</Text>
                </TouchableOpacity>

                {allowClear && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    hitSlop={8} style={styles.clearButton} onPress={handleClear}>
                    <Text style={styles.clearButtonText}>{t('datePicker.clear')}</Text>
                  </TouchableOpacity>
                )}

                <Button
                  title={t('common.confirm')}
                  variant="primary"
                  onPress={handleConfirm}
                  style={styles.confirmBtn}
                />
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
