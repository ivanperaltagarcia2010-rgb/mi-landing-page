import { useEffect, useState } from 'react';
import { useData } from '../state/data';
import { Button, Field, Input, Segmented, cx } from '../components/ui';
import { AvailabilityEditor } from '../components/AvailabilityEditor';
import { RUN_DAYS_LABEL, weekPatternFor } from '../lib/defaults';
import type { ActivityType, Experience, Profile } from '../lib/types';

const DRAFT_KEY = 'rc:onboarding-draft';

const EXPERIENCE: Array<{ value: Experience; title: string; text: string }> = [
  { value: 'new', title: 'Empiezo de cero', text: 'Nunca he corrido con regularidad.' },
  { value: 'returning', title: 'Vuelvo a correr', text: 'Estoy integrando el hábito o lo estoy recuperando.' },
  { value: 'regular', title: 'Corro con regularidad', text: 'Ya corro 20–30 minutos seguidos sin problema.' },
];

export default function Onboarding() {
  const { profile, updateProfile } = useData();
  const [step, setStep] = useState(() => {
    try { return Math.min(2, Number(JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null')?.step) || 0); } catch { return 0; }
  });
  // borrador guardado al momento: si se cierra la app a mitad, no se pierde lo escrito
  const [p, setP] = useState<Profile>(() => {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
      if (d && typeof d === 'object') return { ...profile, ...d.p };
    } catch { /* ignore */ }
    return profile;
  });

  const [nameError, setNameError] = useState('');
  const [busy, setBusy] = useState(false);
  const patch = (x: Partial<Profile>) => setP((v) => ({ ...v, ...x }));
  useEffect(() => {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ p, step })); } catch { /* ignore */ }
  }, [p, step]);
  const chooseExperience = (e: Experience) =>
    patch({
      experience: e,
      preferredType: e === 'regular' ? 'run' : 'run_walk',
      schoolAvailability: weekPatternFor(e, 'school'),
      vacationAvailability: weekPatternFor(e, 'vacation'),
    });

  async function finish() {
    setBusy(true);
    try {
      await updateProfile({ ...p, name: p.name.trim(), onboarded: true });
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
    } catch { setBusy(false); }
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
        <button key={e.value} type="button" onClick={() => chooseExperience(e.value)} aria-pressed={p.experience === e.value} className={cx('w-full rounded-2xl border p-4 text-left transition-all', p.experience === e.value ? 'border-ink bg-surface shadow-soft' : 'border-line hover:border-faint')}>
          <p className="font-medium">{e.title}</p>
          <p className="mt-0.5 text-sm text-muted">{e.text}</p>
          {p.experience === e.value && <p className="mt-2 text-[13px] text-accent-ink">{RUN_DAYS_LABEL[e.value]}</p>}
        </button>
      ))}
      <div className="pt-2">
        <p className="mb-2 text-[13px] font-medium">Tipo de entrenamiento preferido</p>
        <Segmented<ActivityType> value={p.preferredType} onChange={(v) => patch({ preferredType: v })} className="w-full" options={[{ value: 'run', label: 'Carrera' }, { value: 'run_walk', label: 'Combinada' }, { value: 'walk', label: 'Caminata' }]} />
      </div>
    </div>,
    <div key="2">
      <p className="mb-3 text-sm text-muted">
        Te proponemos esta semana según tu nivel. Cambia cualquier día: <span className="text-ink">Correr</span>, <span className="text-ink">Estirar</span> o <span className="text-ink">Descanso</span>, y ajusta los minutos que tienes.
      </p>
      <AvailabilityEditor value={p.schoolAvailability} onChange={(v) => patch({ schoolAvailability: v })} />
      <p className="mt-4 text-xs text-muted">Para vacaciones se usa la misma semana con algo más de tiempo; puedes cambiarla, junto con sus fechas, en tu perfil.</p>
    </div>,
  ];
  const titles = ['Empecemos', 'Tu punto de partida', 'Tu semana'];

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
