import { MaterialIcons } from '@expo/vector-icons';
import { Text, TouchableOpacity, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { createDatePickerStyles } from './date-picker.styles';

export interface MonthYearGridProps {
  viewYear: number;
  viewMonth: number;
  minYear: number;
  minMonth: number;
  maxYear: number;
  maxMonth: number;
  monthNames: string[];
  onChangeYear: (year: number) => void;
  onSelectMonth: (month: number) => void;
}

export function MonthYearGrid({
  viewYear,
  viewMonth,
  minYear,
  minMonth,
  maxYear,
  maxMonth,
  monthNames,
  onChangeYear,
  onSelectMonth,
}: MonthYearGridProps) {
  const theme = useTheme();
  const styles = useThemedStyles(createDatePickerStyles);

  return (
    <View style={styles.monthYearGridContainer}>
      <View style={styles.yearControlRow}>
        <TouchableOpacity
          style={[styles.yearStepBtn, viewYear <= minYear && styles.navArrowBtnDisabled]}
          disabled={viewYear <= minYear}
          accessibilityRole="button"
          onPress={() => onChangeYear(Math.max(minYear, viewYear - 1))}
        >
          <MaterialIcons
            name="remove"
            size={18}
            color={viewYear <= minYear ? theme.border : theme.text}
          />
        </TouchableOpacity>
        <Text style={styles.yearDisplayTitle}>{viewYear}</Text>
        <TouchableOpacity
          style={[styles.yearStepBtn, viewYear >= maxYear && styles.navArrowBtnDisabled]}
          disabled={viewYear >= maxYear}
          accessibilityRole="button"
          onPress={() => onChangeYear(Math.min(maxYear, viewYear + 1))}
        >
          <MaterialIcons
            name="add"
            size={18}
            color={viewYear >= maxYear ? theme.border : theme.text}
          />
        </TouchableOpacity>
      </View>

      <View style={styles.monthsGrid}>
        {monthNames.map((monthTitle, index) => {
          const monthNumber = index + 1;
          const isSelectedMonth = monthNumber === viewMonth;
          const isMonthDisabled =
            (viewYear === minYear && monthNumber < minMonth) ||
            (viewYear === maxYear && monthNumber > maxMonth);

          return (
            <TouchableOpacity
              key={monthNumber}
              style={[
                styles.monthGridItem,
                isSelectedMonth && styles.monthGridItemActive,
                isMonthDisabled && styles.monthGridItemDisabled,
              ]}
              disabled={isMonthDisabled}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelectedMonth, disabled: isMonthDisabled }}
              onPress={() => onSelectMonth(monthNumber)}
            >
              <Text
                style={[
                  styles.monthGridText,
                  isSelectedMonth && styles.monthGridTextActive,
                  isMonthDisabled && styles.monthGridTextDisabled,
                ]}
              >
                {monthTitle}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}
