import React, { useMemo, useState } from 'react';
import {
  BellRing,
  Calendar as CalendarIcon,
  Clock,
  Edit3,
  MapPin,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { MONTH_NAMES_PT } from '@/src/data/budget2026Seed';
import { getMemberStyle } from '@/src/data/familyDefaults';
import type { CalendarEvent, CalendarEventKind, FamilyMemberRole } from '@/src/types/family';

interface CalendarViewProps {
  selectedYear: number;
  selectedMonth: number;
  onSelectMonth: (month: number) => void;
}

const WEEKDAYS_PT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

const RECURRENCE_PRESETS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'Sem repetição (uma única vez)' },
  { value: 1, label: 'Mês a mês (todos os meses)' },
  { value: 2, label: 'De 2 em 2 meses (Bimestral)' },
  { value: 3, label: 'De 3 em 3 meses (Trimestral)' },
  { value: 4, label: 'De 4 em 4 meses (Quadrimestral)' },
  { value: 6, label: 'De 6 em 6 meses (Semestral)' },
  { value: 12, label: 'Todos os anos (12 em 12 meses)' },
];

const PRESET_VALUES = new Set(RECURRENCE_PRESETS.map((p) => p.value));

interface ObligationTemplate {
  label: string;
  title: string;
  kind: CalendarEventKind;
  notes: string;
  recurrenceMonths: number;
}

const OBLIGATION_TEMPLATES: ObligationTemplate[] = [
  {
    label: 'IUC',
    title: 'Pagamento IUC (Imposto Único de Circulação)',
    kind: 'financeiro',
    notes: 'Pagamento anual obrigatório do imposto automóvel',
    recurrenceMonths: 12,
  },
  {
    label: 'IMI',
    title: 'Pagamento IMI',
    kind: 'financeiro',
    notes: 'Prestação do Imposto Municipal sobre Imóveis',
    recurrenceMonths: 4,
  },
  {
    label: 'Seguro Auto',
    title: 'Renovação Seguro Automóvel',
    kind: 'financeiro',
    notes: 'Confirmar valor da apólice e carta verde',
    recurrenceMonths: 12,
  },
  {
    label: 'Inspeção (IPO)',
    title: 'Inspeção Automóvel (IPO)',
    kind: 'casa',
    notes: 'Inspeção periódica obrigatória da viatura',
    recurrenceMonths: 12,
  },
  {
    label: 'Seguro Casa/Saúde',
    title: 'Renovação Seguro Habitação / Saúde',
    kind: 'financeiro',
    notes: 'Revisão periódica da apólice familiar',
    recurrenceMonths: 12,
  },
  {
    label: 'Entrega IRS',
    title: 'Entrega da Declaração de IRS',
    kind: 'financeiro',
    notes: 'Verificar e-Fatura e submeter declaração anual (Abril–Junho)',
    recurrenceMonths: 12,
  },
  {
    label: 'Cartão / Passaporte',
    title: 'Renovação Cartão de Cidadão / Passaporte',
    kind: 'casa',
    notes: 'Confirmar validade dos documentos e agendar renovação',
    recurrenceMonths: 12,
  },
];

function getTodayDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function getRecurrenceLabel(recurrenceMonths?: number): string | null {
  if (!recurrenceMonths || recurrenceMonths <= 0) return null;
  if (recurrenceMonths === 1) return 'Mês a mês';
  if (recurrenceMonths === 12) return 'Anual';
  return `${recurrenceMonths} em ${recurrenceMonths} meses`;
}

function parseDateKey(dateKey: string): { year: number; month: number; day: number } | null {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return { year: parts[0], month: parts[1], day: parts[2] };
}

function formatDateKey(year: number, month: number, day: number): string {
  const maxDay = new Date(year, month, 0).getDate();
  const clampedDay = Math.min(Math.max(1, day), maxDay);
  return `${year}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

function getOccurrenceDateKeyInMonth(
  startDateKey: string,
  recurrenceMonths: number | undefined,
  targetYear: number,
  targetMonth: number
): string | null {
  const parsed = parseDateKey(startDateKey);
  if (!parsed) return null;

  const monthsDiff = (targetYear - parsed.year) * 12 + (targetMonth - parsed.month);
  if (!recurrenceMonths || recurrenceMonths <= 0) {
    return monthsDiff === 0 ? startDateKey : null;
  }

  if (monthsDiff < 0 || monthsDiff % recurrenceMonths !== 0) {
    return null;
  }

  return formatDateKey(targetYear, targetMonth, parsed.day);
}

function getNextOccurrenceDateKey(
  startDateKey: string,
  recurrenceMonths: number | undefined,
  todayKey: string
): string | null {
  if (!recurrenceMonths || recurrenceMonths <= 0) {
    return startDateKey >= todayKey ? startDateKey : null;
  }
  if (startDateKey >= todayKey) {
    return startDateKey;
  }

  const parsed = parseDateKey(startDateKey);
  if (!parsed) return null;

  let year = parsed.year;
  let month = parsed.month;
  for (let step = 0; step < 240; step++) {
    const candidate = formatDateKey(year, month, parsed.day);
    if (candidate >= todayKey) {
      return candidate;
    }
    const totalMonths = year * 12 + (month - 1) + recurrenceMonths;
    year = Math.floor(totalMonths / 12);
    month = (totalMonths % 12) + 1;
  }
  return null;
}

function getCountdownLabel(dateKey: string, todayKey: string): string {
  const [ty, tm, td] = todayKey.split('-').map(Number);
  const [ey, em, ed] = dateKey.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const eventUtc = Date.UTC(ey, em - 1, ed);
  const diffDays = Math.round((eventUtc - todayUtc) / 86_400_000);
  if (diffDays <= 0) return 'Hoje';
  if (diffDays === 1) return 'Amanhã';
  return `Faltam ${diffDays} dias`;
}

interface ExpandedCalendarEvent extends CalendarEvent {
  occurrenceDateKey: string;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  selectedYear,
  selectedMonth,
  onSelectMonth,
}) => {
  const {
    user,
    userIndex,
    members,
    familySettings,
    calendarEvents,
    addCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
  } = useFamilyVault();

  const ownerMemberName =
    members.find((m) => m.uid === user?.uid)?.displayLabel?.trim() ||
    userIndex?.displayLabel?.trim() ||
    user?.displayName?.split(' ')[0]?.trim() ||
    '';

  const defaultMemberName =
    familySettings.members.find(
      (m) => ownerMemberName && m.name.toLowerCase() === ownerMemberName.toLowerCase()
    )?.name ??
    familySettings.members[0]?.name ??
    (ownerMemberName || 'Família');

  const [memberFilter, setMemberFilter] = useState<'Todos' | FamilyMemberRole>('Todos');
  const [selectedDateKey, setSelectedDateKey] = useState(
    `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(
      Math.min(new Date().getDate(), new Date(selectedYear, selectedMonth, 0).getDate())
    ).padStart(2, '0')}`
  );
  const [showAdd, setShowAdd] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [dateKey, setDateKey] = useState(selectedDateKey);
  const [time, setTime] = useState('10:00');
  const [member, setMember] = useState<FamilyMemberRole>(defaultMemberName);
  const [kind, setKind] = useState<CalendarEventKind>('saude');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [recurrencePreset, setRecurrencePreset] = useState<string>('0');
  const [customMonths, setCustomMonths] = useState<string>('2');

  const filterMemberNames = useMemo(() => {
    const names = new Set<string>(familySettings.members.map((m) => m.name));
    if (ownerMemberName) names.add(ownerMemberName);
    for (const ev of calendarEvents) {
      if (ev.member) names.add(ev.member);
    }
    return ['Todos', ...Array.from(names)];
  }, [familySettings.members, ownerMemberName, calendarEvents]);

  const modalMembers = useMemo(() => {
    const names: string[] = [];
    const pushUnique = (raw?: string) => {
      const clean = raw?.trim();
      if (!clean) return;
      if (!names.some((n) => n.toLowerCase() === clean.toLowerCase())) {
        names.push(clean);
      }
    };
    for (const m of familySettings.members) pushUnique(m.name);
    pushUnique(ownerMemberName);
    for (const vm of members) pushUnique(vm.displayLabel);
    pushUnique(member);
    return names.length > 0 ? names : ['Família'];
  }, [familySettings.members, ownerMemberName, members, member]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(selectedYear, selectedMonth - 1, 1);
    const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;
    const cells: Array<{ day: number | null; dateKey: string | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, dateKey: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dk = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, dateKey: dk });
    }
    return cells;
  }, [selectedYear, selectedMonth]);

  const filteredEvents = useMemo(
    () =>
      calendarEvents.filter((ev) =>
        memberFilter === 'Todos' ? true : ev.member === memberFilter
      ),
    [calendarEvents, memberFilter]
  );

  const monthEvents = useMemo<ExpandedCalendarEvent[]>(() => {
    const expanded: ExpandedCalendarEvent[] = [];
    for (const ev of filteredEvents) {
      const occ = getOccurrenceDateKeyInMonth(
        ev.dateKey,
        ev.recurrenceMonths,
        selectedYear,
        selectedMonth
      );
      if (occ) {
        expanded.push({ ...ev, occurrenceDateKey: occ });
      }
    }
    return expanded.sort(
      (a, b) => a.occurrenceDateKey.localeCompare(b.occurrenceDateKey) || a.time.localeCompare(b.time)
    );
  }, [filteredEvents, selectedYear, selectedMonth]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, ExpandedCalendarEvent[]>();
    for (const ev of monthEvents) {
      const list = map.get(ev.occurrenceDateKey) ?? [];
      list.push(ev);
      map.set(ev.occurrenceDateKey, list);
    }
    return map;
  }, [monthEvents]);

  const todayKey = useMemo(() => getTodayDateKey(), []);

  const upcomingEvents = useMemo(() => {
    const list: ExpandedCalendarEvent[] = [];
    for (const ev of filteredEvents) {
      const nextKey = getNextOccurrenceDateKey(ev.dateKey, ev.recurrenceMonths, todayKey);
      if (nextKey) {
        list.push({ ...ev, occurrenceDateKey: nextKey });
      }
    }
    return list
      .sort(
        (a, b) =>
          a.occurrenceDateKey.localeCompare(b.occurrenceDateKey) || a.time.localeCompare(b.time)
      )
      .slice(0, 4);
  }, [filteredEvents, todayKey]);

  const applyRecurrenceToForm = (months?: number) => {
    const val = months && months > 0 ? months : 0;
    if (PRESET_VALUES.has(val)) {
      setRecurrencePreset(String(val));
      setCustomMonths('2');
    } else {
      setRecurrencePreset('custom');
      setCustomMonths(String(val));
    }
  };

  const openNewModal = () => {
    setEditingEventId(null);
    setTitle('');
    setDateKey(selectedDateKey);
    setTime('10:00');
    setMember(defaultMemberName);
    setKind('saude');
    setLocation('');
    setNotes('');
    applyRecurrenceToForm(0);
    setShowAdd(true);
  };

  const openTemplateModal = (tpl: ObligationTemplate) => {
    setEditingEventId(null);
    setTitle(tpl.title);
    setKind(tpl.kind);
    setNotes(tpl.notes);
    setDateKey(selectedDateKey);
    setTime('09:30');
    setMember(defaultMemberName);
    setLocation('');
    applyRecurrenceToForm(tpl.recurrenceMonths);
    setShowAdd(true);
  };

  const openEditModal = (ev: CalendarEvent) => {
    setEditingEventId(ev.id);
    setTitle(ev.title);
    setDateKey(ev.dateKey);
    setTime(ev.time);
    setMember(ev.member);
    setKind(ev.kind);
    setLocation(ev.location ?? '');
    setNotes(ev.notes ?? '');
    applyRecurrenceToForm(ev.recurrenceMonths);
    setShowAdd(true);
  };

  const resolveRecurrenceMonths = (): number => {
    if (recurrencePreset === 'custom') {
      const parsed = Math.round(Number(customMonths));
      return Number.isFinite(parsed) && parsed >= 1 ? Math.min(60, parsed) : 1;
    }
    const parsed = Number(recurrencePreset);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dateKey) return;
    const recurrenceMonths = resolveRecurrenceMonths();
    const payload = {
      title: title.trim(),
      time,
      member,
      kind,
      location: location.trim(),
      notes: notes.trim(),
      reminderMinutes: 60,
      ...(recurrenceMonths > 0 ? { recurrenceMonths } : {}),
    };

    if (editingEventId) {
      await updateCalendarEvent(editingEventId, dateKey, payload);
    } else {
      await addCalendarEvent(dateKey, payload);
    }

    setShowAdd(false);
    setEditingEventId(null);
    setTitle('');
    setLocation('');
    setNotes('');
    applyRecurrenceToForm(0);
  };

  const kindLabels: Record<CalendarEventKind, string> = {
    financeiro: 'Financeiro',
    saude: 'Saúde',
    escola: 'Escola / Formação',
    casa: 'Casa',
    lazer: 'Lazer',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#162640] dark:text-white">
            Calendário Familiar
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {familySettings.texts.calendarSubtitle || 'Compromissos e agenda sincronizada'} ·{' '}
            {MONTH_NAMES_PT[selectedMonth - 1]} {selectedYear}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Mês do calendário"
            value={selectedMonth}
            onChange={(e) => onSelectMonth(Number(e.target.value))}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] px-3 py-2 text-xs font-medium text-[#162640] dark:text-slate-100 min-h-[40px]"
          >
            {MONTH_NAMES_PT.map((m, idx) => (
              <option key={m} value={idx + 1}>
                {m} {selectedYear}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-2 rounded-lg bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2 text-xs font-semibold text-white dark:text-[#0B1320] whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Plus className="h-4 w-4" />
            Novo Lembrete
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-200/60 dark:bg-[#131E30] border border-slate-200/70 dark:border-slate-800 p-1 w-fit max-w-full">
        {filterMemberNames.map((m) => {
          const style = getMemberStyle(familySettings.members, m);
          return (
            <button
              key={m}
              type="button"
              onClick={() => setMemberFilter(m)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                memberFilter === m
                  ? 'bg-white dark:bg-[#1A2840] text-[#283E63] dark:text-[#7CE0BD] shadow-xs font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-[#162640] dark:hover:text-white'
              }`}
            >
              {m !== 'Todos' && <span className={`h-2 w-2 rounded-full ${style.dot}`} />}
              <span>{m}</span>
            </button>
          );
        })}
      </div>

      {/* Upcoming Obligations Countdown + 1-Click Templates */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-slate-100 dark:border-slate-800/80 pb-3.5">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-[#158060] dark:text-[#7CE0BD] shrink-0" />
            <div>
              <h3 className="font-display text-sm font-semibold text-[#162640] dark:text-white">
                Próximas Obrigações & Lembretes
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Agende pagamentos, consultas ou renovações com intervalo mês a mês, 3 em 3, 6 em 6 ou anual.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {OBLIGATION_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => openTemplateModal(tpl)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-2.5 py-1.5 text-xs font-medium text-[#283E63] dark:text-[#7CE0BD] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Plus className="h-3 w-3" />
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        {upcomingEvents.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sem compromissos futuros registados. Utilize os atalhos acima ou clique em{' '}
            <strong>Novo Lembrete</strong> para definir o intervalo de repetição.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {upcomingEvents.map((ev) => {
              const countdown = getCountdownLabel(ev.occurrenceDateKey, todayKey);
              const isUrgent = countdown === 'Hoje' || countdown === 'Amanhã';
              const evMonth = Number(ev.occurrenceDateKey.slice(5, 7));
              const recLabel = getRecurrenceLabel(ev.recurrenceMonths);

              return (
                <button
                  key={`${ev.id}_${ev.occurrenceDateKey}`}
                  type="button"
                  onClick={() => {
                    if (evMonth >= 1 && evMonth <= 12) onSelectMonth(evMonth);
                    setSelectedDateKey(ev.occurrenceDateKey);
                  }}
                  className="text-left rounded-lg border border-slate-100 dark:border-slate-800/80 bg-[#F4F7FA]/70 dark:bg-[#0B1320]/70 px-3.5 py-2.5 hover:border-[#283E63]/40 dark:hover:border-[#7CE0BD]/40 transition-colors"
                >
                  <p
                    className={`font-mono text-[11px] font-semibold tabular-nums ${
                      isUrgent
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-[#158060] dark:text-[#7CE0BD]'
                    }`}
                  >
                    {countdown} · {ev.occurrenceDateKey}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[#162640] dark:text-white truncate">
                    {ev.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {ev.member} · {kindLabels[ev.kind]}
                    {recLabel ? ` · ${recLabel}` : ''}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-4 sm:p-5">
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500 pb-2">
            {WEEKDAYS_PT.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell, i) => {
              if (!cell.day || !cell.dateKey) {
                return <div key={`empty_${i}`} className="h-14 sm:h-16" />;
              }
              const dayEvents = eventsByDate.get(cell.dateKey) ?? [];
              const isSelected = cell.dateKey === selectedDateKey;
              const firstDot =
                dayEvents.length > 0
                  ? getMemberStyle(familySettings.members, dayEvents[0].member).dot
                  : '';

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(cell.dateKey!)}
                  className={`h-14 sm:h-16 rounded-lg border p-1.5 flex flex-col items-start justify-between transition-colors ${
                    isSelected
                      ? 'border-[#283E63] bg-[#85D9BB]/20 dark:border-[#7CE0BD] dark:bg-[#7CE0BD]/12'
                      : 'border-slate-100 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <span
                    className={`font-mono text-xs font-medium tabular-nums ${
                      isSelected
                        ? 'text-[#283E63] dark:text-[#7CE0BD] font-semibold'
                        : 'text-[#162640] dark:text-slate-100'
                    }`}
                  >
                    {cell.day}
                  </span>
                  {dayEvents.length > 0 && (
                    <div className="flex items-center gap-1 w-full">
                      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${firstDot}`} />
                      <span className="text-[10px] font-medium text-[#283E63] dark:text-[#7CE0BD] truncate text-left tabular-nums">
                        {dayEvents.length} evt
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#162640] dark:text-white">
                Compromissos · {MONTH_NAMES_PT[selectedMonth - 1]}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Dia: {selectedDateKey}
              </p>
            </div>
            <CalendarIcon className="h-4 w-4 text-[#283E63] dark:text-[#7CE0BD]" />
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {monthEvents.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Sem eventos agendados.
              </p>
            ) : (
              monthEvents.map((ev) => {
                const isDayHighlighted = ev.occurrenceDateKey === selectedDateKey;
                const style = getMemberStyle(familySettings.members, ev.member);
                const recLabel = getRecurrenceLabel(ev.recurrenceMonths);
                return (
                  <div
                    key={`${ev.id}_${ev.occurrenceDateKey}`}
                    className={`py-3.5 px-2 rounded-lg transition-colors ${
                      isDayHighlighted ? 'bg-[#85D9BB]/18 dark:bg-[#7CE0BD]/10' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#162640] dark:text-white">
                          {ev.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 tabular-nums">
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Clock className="h-3 w-3" />
                            {ev.occurrenceDateKey} · {ev.time}
                          </span>
                          <span>·</span>
                          <span className={`font-medium ${style.text}`}>{ev.member}</span>
                          <span>·</span>
                          <span>{kindLabels[ev.kind]}</span>
                          {recLabel && (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1 font-medium text-[#158060] dark:text-[#7CE0BD]">
                                <Repeat className="h-3 w-3" />
                                {recLabel}
                              </span>
                            </>
                          )}
                        </p>
                        {ev.location && (
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-[#158060] dark:text-[#7CE0BD]" />
                            {ev.location}
                          </p>
                        )}
                        {ev.notes && (
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                            {ev.notes}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(ev)}
                          aria-label={`Editar lembrete ${ev.title}`}
                          className="p-2 text-slate-400 hover:text-[#283E63] dark:hover:text-[#7CE0BD]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCalendarEvent(ev.id)}
                          aria-label={`Eliminar evento ${ev.title}`}
                          className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1320]/50 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] p-6 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#162640] dark:text-white">
                {editingEventId ? 'Editar Lembrete' : 'Novo Compromisso / Lembrete'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                aria-label="Fechar"
                className="p-2 text-slate-400 hover:text-[#162640] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Título
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Consulta médica, IUC, revisão..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white min-h-[44px]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Data inicial
                  </label>
                  <input
                    type="date"
                    value={dateKey}
                    onChange={(e) => setDateKey(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm font-mono text-[#162640] dark:text-white min-h-[44px]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Hora
                  </label>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm font-mono text-[#162640] dark:text-white min-h-[44px]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Intervalo do Lembrete
                </label>
                <select
                  aria-label="Intervalo do Lembrete"
                  value={recurrencePreset}
                  onChange={(e) => setRecurrencePreset(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white min-h-[44px]"
                >
                  {RECURRENCE_PRESETS.map((opt) => (
                    <option key={opt.value} value={String(opt.value)}>
                      {opt.label}
                    </option>
                  ))}
                  <option value="custom">Outro intervalo personalizado (meses)...</option>
                </select>

                {recurrencePreset === 'custom' && (
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      Repetir de
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={customMonths}
                      onChange={(e) => setCustomMonths(e.target.value)}
                      className="w-20 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-sm font-mono text-[#162640] dark:text-white text-center min-h-[40px]"
                      required
                    />
                    <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      em {Math.max(1, Math.round(Number(customMonths) || 1))} meses
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Membro
                  </label>
                  <select
                    value={member}
                    onChange={(e) => setMember(e.target.value as FamilyMemberRole)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white min-h-[44px]"
                  >
                    {modalMembers.map((mName) => (
                      <option key={mName} value={mName}>
                        {mName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Tipo
                  </label>
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value as CalendarEventKind)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white min-h-[44px]"
                  >
                    <option value="saude">Saúde</option>
                    <option value="financeiro">Financeiro</option>
                    <option value="escola">Escola / Formação</option>
                    <option value="casa">Casa</option>
                    <option value="lazer">Lazer</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Local (opcional)
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Notas
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white min-h-[44px]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 min-h-[44px]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-5 py-2.5 text-sm font-semibold text-white dark:text-[#0B1320] min-h-[44px]"
                >
                  {editingEventId ? 'Atualizar' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
