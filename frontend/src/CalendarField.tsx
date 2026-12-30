import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GButton, Icon, T, cardShadow } from './theme';

const pad = (n: number) => String(n).padStart(2, '0');
const format = (y: number, m: number, d: number) => `${String(y).padStart(4, '0')}-${pad(m + 1)}-${pad(d)}`;

export default function CalendarField({
  value,
  onChange,
  disabled,
  error,
  label = 'Planting date',
  title = 'Select planting date',
  allowClear = true,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  error?: string;
  label?: string;
  title?: string;
  allowClear?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const y = month.getFullYear(),
    m = month.getMonth(),
    start = new Date(y, m, 1).getDay(),
    days = new Date(y, m + 1, 0).getDate();

  const move = (delta: number) => setMonth(old => new Date(old.getFullYear(), old.getMonth() + delta, 1));
  const show = () => {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + 'T12:00:00') : new Date();
    const v = Number.isFinite(d.getTime()) ? d : new Date();
    setMonth(new Date(v.getFullYear(), v.getMonth(), 1));
    setOpen(true);
  };
  const choose = (v: string) => {
    onChange(v);
    setOpen(false);
  };

  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Choose ${label.toLowerCase()}`}
        disabled={disabled}
        onPress={show}
        style={[s.field, error && s.invalid]}>
        <View style={s.fieldLeft}>
          <Icon name="calendar" size={16} color={T.emeraldDark} />
          <Text style={[s.valueText, !value && { color: T.muted }]}>{value || 'Select date'}</Text>
        </View>
        <Text style={s.changeText}>Change</Text>
      </Pressable>
      {error ? <Text style={s.error}>{error}</Text> : null}

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={s.safe}>
          <ScrollView contentContainerStyle={s.content}>
            <Text style={s.title}>{title}</Text>
            <View style={s.row}>
              <Pressable accessibilityLabel="Previous year" onPress={() => move(-12)} style={s.nav}>
                <Text style={s.navText}>« Year</Text>
              </Pressable>
              <Text style={s.title}>{y}</Text>
              <Pressable accessibilityLabel="Next year" onPress={() => move(12)} style={s.nav}>
                <Text style={s.navText}>Year »</Text>
              </Pressable>
            </View>
            <View style={s.row}>
              <Pressable accessibilityLabel="Previous month" onPress={() => move(-1)} style={s.nav}>
                <Text style={s.navText}>‹</Text>
              </Pressable>
              <Text style={s.title}>{month.toLocaleDateString('en-GB', { month: 'long' })}</Text>
              <Pressable accessibilityLabel="Next month" onPress={() => move(1)} style={s.nav}>
                <Text style={s.navText}>›</Text>
              </Pressable>
            </View>
            <View style={[s.grid, cardShadow]}>
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => (
                <View key={d} style={s.cell}>
                  <Text style={s.dayHead}>{d}</Text>
                </View>
              ))}
              {Array.from({ length: start }, (_, i) => (
                <View key={'empty' + i} style={s.cell} />
              ))}
              {Array.from({ length: days }, (_, i) => {
                const d = i + 1,
                  v = format(y, m, d),
                  selected = value === v;
                return (
                  <Pressable
                    key={d}
                    accessibilityRole="button"
                    accessibilityLabel={v}
                    accessibilityState={{ selected }}
                    style={[s.cell, selected && s.selected]}
                    onPress={() => choose(v)}>
                    <Text style={{ color: selected ? T.white : T.ink, fontWeight: selected ? '700' : '500' }}>{d}</Text>
                  </Pressable>
                );
              })}
            </View>
            <GButton
              label="Today"
              onPress={() => {
                const now = new Date();
                choose(format(now.getFullYear(), now.getMonth(), now.getDate()));
              }}
            />
            {allowClear && <GButton label="Clear date" variant="sage" onPress={() => choose('')} />}
            <GButton label="Cancel" variant="outline" onPress={() => setOpen(false)} />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '600', color: T.ink },
  field: {
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: 14,
    backgroundColor: T.canvas,
    minHeight: 48,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  valueText: { color: T.ink, fontSize: 14, fontWeight: '600' },
  changeText: { color: T.emeraldMid, fontSize: 12, fontWeight: '600' },
  invalid: { borderColor: T.redFg, borderWidth: 1.5 },
  error: { color: T.redFg, fontSize: 12 },
  safe: { flex: 1, backgroundColor: T.canvas },
  content: { padding: 24, gap: 14 },
  title: { fontSize: 20, fontWeight: '700', color: T.ink },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  nav: { paddingVertical: 10, paddingHorizontal: 16, backgroundColor: T.sage, borderRadius: 12, alignItems: 'center' },
  navText: { color: T.emeraldDark, fontWeight: '600' },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: T.white,
    borderRadius: 20,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: T.border,
  },
  dayHead: { fontSize: 11, fontWeight: '700', color: T.muted },
  cell: { width: '14.2857%', height: 44, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: T.ctaEnd, borderRadius: 12 },
});
