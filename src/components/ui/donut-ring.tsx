import { GestureResponderEvent, Pressable, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Colors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { createChartsStyles } from './charts.styles';

const DONUT_SIZE = 208;
const DONUT_CENTER = DONUT_SIZE / 2;
const DONUT_RADIUS = 76;
const INNER_HIT_RADIUS = 52;

export interface DonutRingItem {
  id: string;
  name: string;
  amount: number;
  color?: string | null;
}

export interface DonutRingProps {
  items: DonutRingItem[];
  totalAmount: number;
  selectedItem: DonutRingItem | null;
  categoriesLabel: string;
  trackColor: string;
  onSelectItem: (item: DonutRingItem) => void;
}

function describeDonutArc(
  cx: number,
  cy: number,
  radius: number,
  startFraction: number,
  endFraction: number
): string {
  const startAngle = startFraction * 2 * Math.PI - Math.PI / 2;
  const endAngle = endFraction * 2 * Math.PI - Math.PI / 2;
  const x1 = cx + radius * Math.cos(startAngle);
  const y1 = cy + radius * Math.sin(startAngle);
  const x2 = cx + radius * Math.cos(endAngle);
  const y2 = cy + radius * Math.sin(endAngle);
  const largeArcFlag = endFraction - startFraction > 0.5 ? 1 : 0;
  return `M ${x1} ${y1} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2} ${y2}`;
}

function resolvePressPoint(event: GestureResponderEvent): { x: number; y: number } | null {
  const native = event.nativeEvent as GestureResponderEvent['nativeEvent'] & {
    clientX?: number;
    clientY?: number;
    offsetX?: number;
    offsetY?: number;
  };

  if (Number.isFinite(native.locationX) && Number.isFinite(native.locationY)) {
    return { x: native.locationX, y: native.locationY };
  }

  const target = event.currentTarget as unknown as {
    getBoundingClientRect?: () => { left: number; top: number };
  };
  if (
    typeof target?.getBoundingClientRect === 'function' &&
    typeof native.clientX === 'number' &&
    Number.isFinite(native.clientX) &&
    typeof native.clientY === 'number' &&
    Number.isFinite(native.clientY)
  ) {
    const rect = target.getBoundingClientRect();
    return { x: native.clientX - rect.left, y: native.clientY - rect.top };
  }

  if (
    typeof native.offsetX === 'number' &&
    Number.isFinite(native.offsetX) &&
    typeof native.offsetY === 'number' &&
    Number.isFinite(native.offsetY)
  ) {
    return { x: native.offsetX, y: native.offsetY };
  }

  return null;
}

export function DonutRing({
  items,
  totalAmount,
  selectedItem,
  categoriesLabel,
  trackColor,
  onSelectItem,
}: DonutRingProps) {
  const styles = useThemedStyles(createChartsStyles);
  const safeTotal = totalAmount > 0 ? totalAmount : 1;

  const segments: { item: DonutRingItem; startFraction: number; endFraction: number }[] = [];
  let cursor = 0;
  for (const item of items) {
    const startFraction = cursor;
    const endFraction = startFraction + item.amount / safeTotal;
    segments.push({ item, startFraction, endFraction });
    cursor = endFraction;
  }

  const orderedSegments = selectedItem
    ? [
        ...segments.filter((seg) => seg.item.id !== selectedItem.id),
        ...segments.filter((seg) => seg.item.id === selectedItem.id),
      ]
    : segments;

  const handleDonutPress = (event: GestureResponderEvent) => {
    if (segments.length === 0) return;
    const point = resolvePressPoint(event);
    if (!point) return;

    const dx = point.x - DONUT_CENTER;
    const dy = point.y - DONUT_CENTER;
    const distance = Math.hypot(dx, dy);

    if (distance < INNER_HIT_RADIUS) {
      if (selectedItem) onSelectItem(selectedItem);
      return;
    }
    if (distance > DONUT_CENTER) return;

    let fraction = (Math.atan2(dy, dx) + Math.PI / 2) / (2 * Math.PI);
    if (fraction < 0) fraction += 1;

    const hit =
      segments.find((seg) => fraction >= seg.startFraction && fraction <= seg.endFraction) ??
      segments[segments.length - 1];
    if (hit) {
      onSelectItem(hit.item);
    }
  };

  return (
    <Pressable style={styles.donut} onPress={handleDonutPress}>
      <View pointerEvents="none">
        <Svg width={DONUT_SIZE} height={DONUT_SIZE} viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`}>
          <Circle
            cx={DONUT_CENTER}
            cy={DONUT_CENTER}
            r={DONUT_RADIUS}
            fill="none"
            stroke={trackColor}
            strokeWidth={26}
          />
          {orderedSegments.map(({ item, startFraction, endFraction }) => {
            const itemColor = item.color || Colors.primaryDark;
            const isSelected = selectedItem?.id === item.id;
            const opacity = selectedItem && !isSelected ? 0.35 : 1;
            const strokeWidth = isSelected ? 32 : 26;

            if (endFraction - startFraction >= 0.9999) {
              return (
                <Circle
                  key={item.id}
                  cx={DONUT_CENTER}
                  cy={DONUT_CENTER}
                  r={DONUT_RADIUS}
                  fill="none"
                  stroke={itemColor}
                  strokeWidth={strokeWidth}
                  opacity={opacity}
                />
              );
            }

            return (
              <Path
                key={item.id}
                d={describeDonutArc(DONUT_CENTER, DONUT_CENTER, DONUT_RADIUS, startFraction, endFraction)}
                fill="none"
                stroke={itemColor}
                strokeWidth={strokeWidth}
                opacity={opacity}
              />
            );
          })}
        </Svg>
      </View>
      <View style={styles.donutCenter}>
        {selectedItem ? (
          <>
            <Text
              style={[
                styles.donutSelectedValue,
                { color: selectedItem.color || Colors.primaryStrong },
              ]}
            >
              {Math.round((selectedItem.amount / safeTotal) * 100)}%
            </Text>
            <Text style={styles.donutSelectedLabel} numberOfLines={2}>
              {selectedItem.name}
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.donutValue}>{items.length}</Text>
            <Text style={styles.donutLabel} numberOfLines={2}>
              {categoriesLabel}
            </Text>
          </>
        )}
      </View>
    </Pressable>
  );
}
