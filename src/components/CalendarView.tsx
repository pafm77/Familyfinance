import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, Clock, MapPin, Plus, Trash2, X } from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { MONTH_NAMES_PT } from '@/src/data/budget2026Seed';
import { getMemberStyle } from '@/src/data/familyDefaults';
import type { CalendarEventKind, FamilyMemberRole } from '@/src/types/family';

interface CalendarViewProps {
  selectedYear: number;
  selectedMonth: number;
  onSelectMonth: (month: number) => void;
}

const WEEKDAYS_PT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

export const CalendarView: React.FC<CalendarViewProps> = ({
  selectedYear,
  selectedMonth,
  onSelectMonth,
}) => {
  const { familySettings, calendarEvents, addCalendarEvent, deleteCalendarEvent } = useFamilyVault();

  const defaultMemberName =
    familySettings.members[0]?.name ?? 'Família';

  const [memberFilter, setMemberFilter] = useState<'Todos' | FamilyMemberRole>('Todos');
  const [selectedDateKey, setSelectedDateKey] = useState(
    `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(
      Math.min(new Date().getDate(), new Date(selectedYear, selectedMonth, 0).getDate())
    ).padStart(2, '0')}`
  );
  const [showAdd, setShowAdd] = useState(false);

  const [title, setTitle] = useState('');
  const [dateKey, setDateKey] = useState(selectedDateKey);
  const [time, setTime] = useState('10:00');
  const [member, setMember] = useState<FamilyMemberRole>(defaultMemberName);
  const [kind, setKind] = useState<CalendarEventKind>('saude');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');

  const filterMemberNames = useMemo(() => {
    const names = new Set<string>(familySettings.members.map((m) => m.name));
    for (const ev of calendarEvents) {
      if (ev.member) names.add(ev.member);
    }
    return ['Todos', ...Array.from(names)];
  }, [familySettings.members, calendarEvents]);

  const modalMembers = useMemo(() => {
    const names = familySettings.members.map((m) => m.name);
    if (member && !names.includes(member)) {
      names.push(member);
    }
    return names.length > 0 ? names : ['Família'];
  }, [familySettings.members, member]);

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

  const monthEvents = useMemo(() => {
    const prefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-`;
    return filteredEvents.filter((ev) => ev.dateKey.startsWith(prefix));
  }, [filteredEvents, selectedYear, selectedMonth]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, typeof filteredEvents>();
    for (const ev of monthEvents) {
      const list = map.get(ev.dateKey) ?? [];
      list.push(ev);
      map.set(ev.dateKey, list);
    }
    return map;
  }, [monthEvents]);

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dateKey) return;
    await addCalendarEvent(dateKey, {
      title: title.trim(),
      time,
      member,
      kind,
      location: location.trim(),
      notes: notes.trim(),
      reminderMinutes: 60,
    });
    setShowAdd(false);
    setTitle('');
    setLocation('');
    setNotes('');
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
            onClick={() => {
              setDateKey(selectedDateKey);
              setMember(defaultMemberName);
              setShowAdd(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2 text-xs font-semibold text-white dark:text-[#0B1320] whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Plus className="h-4 w-4" />
            Novo Evento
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
              const firstDot = dayEvents.length > 0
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
                    className={`font-mono text-xs font-medium ${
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
                      <span className="text-[10px] font-medium text-[#283E63] dark:text-[#7CE0BD] truncate text-left">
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
              <p className="text-xs text-slate-500 dark:text-slate-400">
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
                const isDayHighlighted = ev.dateKey === selectedDateKey;
                const style = getMemberStyle(familySettings.members, ev.member);
                return (
                  <div
                    key={ev.id}
                    className={`py-3.5 px-2 rounded-lg transition-colors ${
                      isDayHighlighted ? 'bg-[#85D9BB]/18 dark:bg-[#7CE0BD]/10' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#162640] dark:text-white">
                          {ev.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Clock className="h-3 w-3" />
                            {ev.dateKey} · {ev.time}
                          </span>
                          <span>·</span>
                          <span className={`font-medium ${style.text}`}>{ev.member}</span>
                          <span>·</span>
                          <span>{kindLabels[ev.kind]}</span>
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
                      <button
                        type="button"
                        onClick={() => deleteCalendarEvent(ev.id)}
                        aria-label={`Eliminar evento ${ev.title}`}
                        className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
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
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#162640] dark:text-white">
                Novo Compromisso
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

            <form onSubmit={handleAddEvent} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Título
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Consulta médica, reunião escolar..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Data
                  </label>
                  <input
                    type="date"
                    value={dateKey}
                    onChange={(e) => setDateKey(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm font-mono text-[#162640] dark:text-white"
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
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm font-mono text-[#162640] dark:text-white"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Membro
                  </label>
                  <select
                    value={member}
                    onChange={(e) => setMember(e.target.value as FamilyMemberRole)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white"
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
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white"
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
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white"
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
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-5 py-2.5 text-sm font-semibold text-white dark:text-[#0B1320]"
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
