import { useState } from 'react';
import { useData } from '../state/data';
import { Button, Field, Input, Segmented, cx } from '../components/ui';
import { AvailabilityEditor } from '../components/AvailabilityEditor';
import type { ActivityType, Experience, Profile } from '../lib/types';

const EXPERIENCE: Array<{ value: Experience; title: string; text: string }> = [
  { value: 'new', title: 'Empiezo de cero', text: 'Nunca he corrido con regularidad.' },
  { value: 'returning', title: 'Vuelvo a correr', text: 'Corría antes y quiero recuperar el hábito.' },
  { value: 'regular', title: 'Corro con regularidad', text: 'Ya corro 20–30 minutos seguidos sin problema.' },
];

export default function Onboarding() {
  const { profile, updateProfile } = useData();
  const [step, setStep] = useState(0);
  const [p, setP] = useState<Profile>(profile);
  const [nameError, setNameError] = useState('');
  const [busy, setBusy] = useState(false);
  const patch = (x: Partial<Profile>) => setP((v) => ({ ...v, ...x }));

  async function finish() {
    setBusy(true);
    try { await updateProfile({ ...p, onboarded: true }); } catch { setBusy(false); }
  }

  const steps = [
    <div key="0" className="space-y-5">
      <Field label="¿Cómo te llamas?" htmlFor="o-name" error={nameError}>
        <Input id="o-name" autoFocus value={p.name} onChange={(e) => patch({ name: e.target.value })} placeholder="Tu nombre" maxLength={40} invalid={!!nameError} />
      </Field>
      <Field label="Edad" htmlFor="o-age" optional>
        <Input id="o-age" inputMode="numeric" value={p.age ?? ''} onChange={(e) => patch({ age: e.target.value ? Math.max(0, Math.min(110, Number(e.target.value) || 0)) : undefined })} className="w-28" />
      </Field>
    </div>,
    <div key="1" className="space-y-3">
      {EXPERIENCE.map((e) => (
        <button key={e.value} type="button" onClick={() => patch({ experience: e.value, preferredType: e.value === 'regular' ? 'run' : 'run_walk' })} className={cx('w-full rounded-2xl border p-4 text-left transition-all', p.experience === e.value ? 'border-ink bg-surface shadow-soft' : 'border-line hover:border-faint')}>
          <p className="font-medium">{e.title}</p>
          <p className="mt-0.5 text-sm text-muted">{e.text}</p>
        </button>
      ))}
      <div className="pt-2">
        <p className="mb-2 text-[13px] font-medium">Tipo de entrenamiento preferido</p>
        <Segmented<ActivityType> value={p.preferredType} onChange={(v) => patch({ preferredType: v })} className="w-full" options={[{ value: 'run', label: 'Carrera' }, { value: 'run_walk', label: 'Combinada' }, { value: 'walk', label: 'Caminata' }]} />
      </div>
    </div>,
    <div key="2">
      <p className="mb-3 text-sm text-muted">Periodo escolar: ¿qué días puedes entrenar y cuánto tiempo? Los fines de semana suelen ser tus días principales.</p>
      <AvailabilityEditor value={p.schoolAvailability} onChange={(v) => patch({ schoolAvailability: v })} />
      <p className="mt-4 text-xs text-muted">La disponibilidad de vacaciones y sus fechas se configuran en tu perfil.</p>
    </div>,
  ];
  const titles = ['Empecemos', 'Tu punto de partida', 'Tu disponibilidad'];

  return (
    <div className="flex min-h-dvh items-center justify-center px-5 py-10">
      <div className="w-full max-w-md animate-fade-up">
        <p className="eyebrow text-center">Running Club</p>
        <h1 className="display mt-3 text-center text-5xl">{titles[step]}</h1>
        <div className="mx-auto mt-5 flex w-24 gap-1.5">
          {titles.map((_, i) => <span key={i} className={cx('h-1 flex-1 rounded-full transition-colors', i <= step ? 'bg-accent' : 'bg-line')} />)}
        </div>
        <div className="card mt-8 p-6" key={step}>
          <div className="animate-fade-in">{steps[step]}</div>
        </div>
        <div className="mt-6 flex justify-between">
          <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0}>Atrás</Button>
          {step < steps.length - 1 ? (
            <Button
              onClick={() => {
                if (step === 0 && !p.name.trim()) return setNameError('Dinos cómo llamarte.');
                setNameError('');
                setStep((s) => s + 1);
              }}
            >
              Continuar
            </Button>
          ) : (
            <Button onClick={finish} loading={busy}>Entrar en mi club</Button>
          )}
        </div>
        <p className="mt-8 text-center text-xs text-faint">Tus datos son privados y se guardan solo para ti.</p>
      </div>
    </div>
  );
}
