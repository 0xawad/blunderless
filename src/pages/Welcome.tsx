// First run: meet Knox, pick how hard he goes on you, connect an account (or not).
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { copy } from '../copy';
import { setSetting } from '../srs/db';
import { AccountForm } from '../components/AccountForm';
import { KnoxAvatar, KnoxSays } from '../components/Knox';
import { RoastPicker } from '../components/RoastPicker';
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon } from '../components/icons';

export function Welcome() {
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);

  const finish = async () => {
    await setSetting('onboarded', true);
    navigate('/', { replace: true });
  };

  return (
    <div className="wl">
      <div className="wl-top">
        <span className="wl-brand">
          <KnoxAvatar size={30} />
          {copy.brand}
        </span>
        <span className="wl-step num" aria-hidden>{copy.welcome.step(step, 2)}</span>
      </div>

      {step === 1 ? (
        <div className="wl-pane" key="1">
          <div className="wl-hero">
            <KnoxAvatar size={112} className="wl-knox" />
            <p className="kicker">{copy.welcome.eyebrow}</p>
            <h1>{copy.welcome.title}</h1>
          </div>
          <KnoxSays>{copy.welcome.body}</KnoxSays>
          <ul className="wl-points">
            {copy.welcome.points.map((p) => (
              <li key={p}>
                <CheckIcon />
                {p}
              </li>
            ))}
          </ul>
          <section className="wl-roast">
            <h2>{copy.welcome.roastTitle}</h2>
            <p className="muted small">{copy.welcome.roastNote}</p>
            <RoastPicker />
          </section>
          <button type="button" className="btn primary lg block" onClick={() => setStep(2)}>
            {copy.welcome.next}
            <ArrowRightIcon />
          </button>
        </div>
      ) : (
        <div className="wl-pane" key="2">
          <button type="button" className="back linklike" onClick={() => setStep(1)}>
            <ArrowLeftIcon />
            {copy.welcome.back}
          </button>
          <h1>{copy.welcome.connect}</h1>
          <KnoxSays mood="impressed">{copy.welcome.usernameHint}</KnoxSays>
          <section className="panel wl-connect">
            <AccountForm onSaved={() => void finish()} submitLabel={copy.welcome.cta} />
          </section>
          <div className="wl-skip">
            <button type="button" className="btn ghost" onClick={() => void finish()}>{copy.welcome.skip}</button>
            <p className="muted small">{copy.welcome.skipNote}</p>
          </div>
        </div>
      )}
    </div>
  );
}
