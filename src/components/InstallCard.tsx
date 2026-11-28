// "Install the app": the browser's own prompt where there is one, instructions where there is not.
import { copy } from '../copy';
import { promptInstall, useInstall } from '../install';
import { CheckIcon, DownloadIcon, ShareIcon } from './icons';

export function InstallCard() {
  const state = useInstall();
  return (
    <section className={`install-card ${state}`}>
      <span className="install-icon" aria-hidden>{state === 'installed' ? <CheckIcon /> : <DownloadIcon />}</span>
      <div className="install-text">
        <strong>{copy.you.install}</strong>
        <span>
          {state === 'installed'
            ? copy.you.installed
            : state === 'ios'
              ? copy.you.iosHint
              : state === 'manual'
                ? `${copy.you.installSub} ${copy.you.manualHint}`
                : copy.you.installSub}
        </span>
      </div>
      {state === 'available' && (
        <button type="button" className="btn primary" onClick={() => void promptInstall()}>
          <DownloadIcon />
          {copy.you.installCta}
        </button>
      )}
      {state === 'ios' && <ShareIcon className="install-share" aria-hidden />}
    </section>
  );
}
